/** Parser-derived edits select native keys independently of comments or ownership tags. */
import * as Effect from "effect/Effect";
import * as Equal from "effect/Equal";
import * as Predicate from "effect/Predicate";
import { parseTOML, type AST } from "toml-eslint-parser";
import { McpConfigInvalid } from "../errors.js";
import { stringifyToml, stringifyTomlKey, stringifyTomlValue } from "../toml.js";

const inlineValue = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(inlineValue).join(", ")}]`;
  if (typeof value === "object" && value !== null)
    return `{ ${Object.entries(value)
      .map(([key, item]) => `${stringifyTomlKey(key)} = ${inlineValue(item)}`)
      .join(", ")} }`;
  return stringifyTomlValue(value);
};

const keyParts = (node: AST.TOMLKeyValue) =>
  node.key.keys.map((key) => (key.type === "TOMLBare" ? key.name : key.value));

/** The flag alone may change only if every other field already matches. */
const flagChange = (existing: unknown, entry: Readonly<Record<string, unknown>> | undefined) => {
  if (entry === undefined || !Predicate.isObject(existing)) return undefined;
  for (const [name, value] of Object.entries(entry)) {
    if (
      typeof value === "boolean" &&
      typeof existing[name] === "boolean" &&
      Equal.equals({ ...existing, [name]: value }, entry)
    )
      return { name, text: String(value) };
  }
  return undefined;
};

const tableText = (
  target: ReadonlyArray<string>,
  entry: Readonly<Record<string, unknown>>,
  eol: string,
) => {
  const parentHeaders = new Set(
    target.slice(0, -1).map(
      (_, index) =>
        `[${target
          .slice(0, index + 1)
          .map(stringifyTomlKey)
          .join(".")}]`,
    ),
  );
  const nested = target.reduceRight<Readonly<Record<string, unknown>>>(
    (value, key) => Object.fromEntries([[key, value]]),
    entry,
  );
  return stringifyToml(nested)
    .split("\n")
    .filter((line) => !parentHeaders.has(line))
    .join(eol)
    .trimStart();
};

/** Remove the syntax's own lines, leaving adjacent whitespace and comments alone.
 * A trailing comment becomes a standalone comment when its syntax disappears. */
const replaceLines = (
  document: AST.TOMLProgram,
  raw: string,
  spans: ReadonlyArray<AST.Range>,
  text: string,
  eol: string,
) => {
  if (spans.length === 0) {
    if (text === "") return raw;
    return raw + (raw === "" || raw.endsWith("\n") ? "" : eol) + text + eol;
  }
  let result = "";
  let cursor = 0;
  for (const [start, end] of spans) {
    const first = raw.lastIndexOf("\n", start - 1) + 1;
    const newline = raw.indexOf("\n", end);
    const next = newline < 0 ? raw.length : newline + 1;
    const gap = raw.slice(cursor, first);
    // A separator between two selected nested tables belongs to those tables.
    if (cursor === 0 || !/^\s*$/u.test(gap)) result += gap;
    for (const comment of document.comments) {
      if (comment.range[0] < first || comment.range[0] >= next) continue;
      const line = raw.lastIndexOf("\n", comment.range[0] - 1) + 1;
      const prefix = raw.slice(line, comment.range[0]);
      result += (/^[ \t]*$/u.test(prefix) ? prefix : "") + raw.slice(...comment.range) + eol;
    }
    if (cursor === 0 && text !== "") result += text + (newline < 0 ? "" : eol);
    cursor = next;
  }
  return result + raw.slice(cursor);
};

export const editNativeTomlMcpEntry = (
  raw: string,
  serversPath: ReadonlyArray<string>,
  serverName: string,
  entry: Readonly<Record<string, unknown>> | undefined,
  existing?: unknown,
) =>
  Effect.try({
    try: () => {
      const document = parseTOML(raw);
      const target = [...serversPath, serverName];
      const owns = (keys: ReadonlyArray<string | number>) =>
        target.every((part, index) => keys[index] === part);
      const ancestor = (keys: ReadonlyArray<string | number>) =>
        keys.length < target.length && keys.every((part, index) => target[index] === part);
      const eol = raw.includes("\r\n") ? "\r\n" : "\n";
      const spans: Array<AST.Range> = [];
      const flag = flagChange(existing, entry);
      let flagRange: AST.Range | undefined;
      let replacementKey: string | undefined;
      const inspectFlag = (node: AST.TOMLKeyValue, keys: ReadonlyArray<string | number>) => {
        if (flag === undefined) return;
        if (keys.length === target.length + 1 && keys.at(-1) === flag.name)
          flagRange = node.value.range;
        if (keys.length === target.length && node.value.type === "TOMLInlineTable") {
          for (const child of node.value.body) {
            const parts = keyParts(child);
            if (parts.length === 1 && parts[0] === flag.name) flagRange = child.value.range;
          }
        }
      };
      const inlineSelections: Array<{
        readonly node: AST.TOMLKeyValue;
        readonly table: AST.TOMLInlineTable;
        readonly parentKeys: ReadonlyArray<string | number>;
      }> = [];
      let inlineEdit:
        { readonly start: number; readonly end: number; readonly text: string } | undefined;
      const visit = (node: AST.TOMLKeyValue, parent: ReadonlyArray<string | number>) => {
        const keys = [...parent, ...keyParts(node)];
        if (owns(keys)) {
          inspectFlag(node, keys);
          if (node.parent.type === "TOMLInlineTable") {
            if (entry !== undefined && keys.length === target.length) {
              inlineEdit = {
                start: node.value.range[0],
                end: node.value.range[1],
                text: inlineValue(entry),
              };
            } else {
              inlineSelections.push({ node, table: node.parent, parentKeys: parent });
            }
          } else {
            if (spans.length === 0)
              replacementKey = target.slice(parent.length).map(stringifyTomlKey).join(".");
            spans.push(node.range);
          }
          return;
        }
        if (ancestor(keys) && node.value.type === "TOMLInlineTable") {
          for (const child of node.value.body) visit(child, keys);
          // An inline ancestor is closed to table extensions. Insert into it directly.
          if (
            entry !== undefined &&
            inlineEdit === undefined &&
            inlineSelections.length === 0 &&
            spans.length === 0
          ) {
            const remaining = target.slice(keys.length);
            const key = remaining.map(stringifyTomlKey).join(".");
            inlineEdit = {
              start: node.value.range[1] - 1,
              end: node.value.range[1] - 1,
              text: `${node.value.body.length === 0 ? "" : ", "}${key} = ${inlineValue(entry)}`,
            };
          }
        }
      };
      for (const node of document.body[0].body) {
        if (node.type === "TOMLTable" && owns(node.resolvedKey)) {
          spans.push(node.range);
          for (const child of node.body)
            inspectFlag(child, [...node.resolvedKey, ...keyParts(child)]);
        } else if (node.type === "TOMLTable") {
          for (const child of node.body) visit(child, node.resolvedKey);
        } else visit(node, []);
      }
      const selectedInline = inlineSelections[0];
      if (selectedInline !== undefined) {
        const { table, parentKeys } = selectedInline;
        const selected = new Set(inlineSelections.map(({ node }) => node));
        const runs: Array<readonly [number, number]> = [];
        for (let index = 0; index < table.body.length; index++) {
          const first = table.body[index];
          if (first === undefined || !selected.has(first)) continue;
          let lastIndex = index;
          while (true) {
            const next = table.body[lastIndex + 1];
            if (next === undefined || !selected.has(next)) break;
            lastIndex++;
          }
          const last = table.body[lastIndex];
          if (last === undefined) continue;
          const after = table.body[lastIndex + 1];
          const before = table.body[index - 1];
          runs.push([
            after !== undefined || before === undefined ? first.range[0] : before.range[1],
            after === undefined ? last.range[1] : after.range[0],
          ]);
          index = lastIndex;
        }
        let text = raw.slice(table.range[0], table.range[1]);
        for (const [start, end] of runs.reverse())
          text = text.slice(0, start - table.range[0]) + text.slice(end - table.range[0]);
        if (entry !== undefined) {
          const key = target.slice(parentKeys.length).map(stringifyTomlKey).join(".");
          const remaining = table.body.some((node) => !selected.has(node));
          text = text.slice(0, -1) + `${remaining ? ", " : ""}${key} = ${inlineValue(entry)} }`;
        }
        inlineEdit = { start: table.range[0], end: table.range[1], text };
      }
      const edit =
        flag !== undefined && flagRange !== undefined
          ? { start: flagRange[0], end: flagRange[1], text: flag.text }
          : inlineEdit;
      const result =
        edit === undefined
          ? replaceLines(
              document,
              raw,
              spans,
              entry === undefined
                ? ""
                : replacementKey === undefined
                  ? tableText(target, entry, eol)
                  : `${replacementKey} = ${inlineValue(entry)}`,
              eol,
            )
          : raw.slice(0, edit.start) + edit.text + raw.slice(edit.end);
      parseTOML(result);
      return result;
    },
    catch: (cause) =>
      new McpConfigInvalid({
        detail: "Cannot edit the selected native TOML MCP entry safely",
        cause,
      }),
  });

export const detachNativeTomlMcpEntry = (
  raw: string,
  serversPath: ReadonlyArray<string>,
  serverName: string,
) => editNativeTomlMcpEntry(raw, serversPath, serverName, undefined);
