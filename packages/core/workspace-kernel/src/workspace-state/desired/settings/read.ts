import { readFileStringIfPresent } from "@agentxm/host-primitives";
import { annotateWork, withWork } from "@agentxm/host-primitives/work-observation";
/** The strict `axm.json` read: raw bytes, then JSON parse and schema decode. */

import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as SchemaIssue from "effect/SchemaIssue";
import { formatSchemaIssuesToLines } from "@agentxm/extension-model/unstable/schema-issues";
import type { RawSourceBytes } from "../source-bytes.js";
import { SettingsDecodeError, SettingsIoError, SettingsParseError } from "./errors.js";
import { SettingsSchema, type Settings } from "./schema.js";
import * as Predicate from "effect/Predicate";
import { freezeWorkspaceValue } from "../freeze-value.js";

/**
 * Deep-freeze a value produced by `JSON.parse`. The walk keeps its own work
 * stack, so nesting as deep as the parser accepts cannot exhaust the call stack.
 */
const freezeParsedJson = (root: unknown): unknown => {
  const pending: Array<unknown> = [root];
  while (pending.length > 0) {
    const next = pending.pop();
    if (Predicate.isObjectOrArray(next) && !Object.isFrozen(next)) {
      Object.freeze(next);
      for (const child of Object.values(next)) pending.push(child);
    }
  }
  return root;
};

/** Parse text as plain JSON into a deep-frozen value; none when it is not JSON. */
export const parseSettingsJson = (text: string): Option.Option<unknown> => {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return Option.none();
  }
  return Option.some(freezeParsedJson(value));
};

/** Syntax belongs to this exact physical capture. Tolerant readers share it even if schema decoding fails. */
export interface SettingsSourceBytes extends RawSourceBytes {
  readonly syntax: Effect.Effect<Option.Option<unknown>>;
}

/** The settings bytes at `settingsPath`, or none when the file is absent. */
export const readSettingsBytes = Effect.fn("workspace.read-model.state.settings.raw")(
  function* (deps: {
    readonly fs: FileSystem.FileSystem;
    readonly settingsPath: string;
    readonly readText?: FileSystem.FileSystem["readFileString"];
  }) {
    const { fs, settingsPath } = deps;
    const text = yield* readFileStringIfPresent(
      { readFileString: deps.readText ?? fs.readFileString },
      settingsPath,
    ).pipe(Effect.mapError((cause) => new SettingsIoError({ path: settingsPath, cause })));
    if (Option.isNone(text)) return Option.none<SettingsSourceBytes>();
    const bytes = text.value;
    const syntax = yield* Effect.cached(Effect.sync(() => parseSettingsJson(bytes)));
    return Option.some<SettingsSourceBytes>(Object.freeze({ path: settingsPath, bytes, syntax }));
  },
);

/** Decode settings bytes with the same strict schema policy for every caller. */
const decodeSettingsSyntax = Effect.fnUntraced(
  function* (path: string, syntax: Effect.Effect<Option.Option<unknown>>) {
    yield* annotateWork({ "axm.work.count": 1 });
    const source = yield* syntax;
    if (Option.isNone(source))
      return yield* new SettingsParseError({
        path,
        raw: "[Settings input withheld]",
        cause: new Error("Settings JSON syntax is invalid; input values are withheld"),
      });
    const parsed = source.value;
    return yield* Schema.decodeUnknownEffect(SettingsSchema)(parsed, {
      onExcessProperty: "error",
    }).pipe(
      Effect.mapError(
        (error) =>
          new SettingsDecodeError({
            path,
            issues:
              typeof parsed === "object" && parsed !== null && "mcpServers" in parsed
                ? SchemaIssue.makeFormatterStandardSchemaV1()(error.issue)
                    .issues.slice(0, 5)
                    .map(
                      (item) =>
                        `${(item.path ?? []).map((part) => (typeof part === "object" && part !== null && "key" in part ? String(part.key) : String(part))).join(".")}: invalid settings value (MCP input values withheld)`,
                    )
                : formatSchemaIssuesToLines(error.issue),
            raw:
              typeof parsed === "object" && parsed !== null && "mcpServers" in parsed
                ? "[MCP settings input withheld]"
                : parsed,
          }),
      ),
    );
  },
  (effect) => withWork("axm.parse.settings", effect),
);

export const decodeSettingsBytes = (path: string, bytes: string) =>
  decodeSettingsSyntax(
    path,
    Effect.sync(() => parseSettingsJson(bytes)),
  );

/** Strictly decode an available settings document for both workspace and Registry readers. */
export const decodeSettingsDocument = Effect.fn("workspace.read-model.state.settings")(function* (
  raw: Effect.Effect<Option.Option<SettingsSourceBytes>, SettingsIoError>,
) {
  const input = yield* raw;
  if (Option.isNone(input)) return Option.none<Settings>();
  return Option.some(
    freezeWorkspaceValue(yield* decodeSettingsSyntax(input.value.path, input.value.syntax)),
  );
});
