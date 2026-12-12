/**
 * Generic YAML frontmatter parser.
 *
 * Parses content that may begin with a YAML frontmatter block delimited
 * by `---`. Returns the parsed frontmatter as `unknown` so each consumer
 * can apply its own Schema validation.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { CurrentContentSyntax } from "./syntax.js";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import YAML, { YAMLParseError } from "yaml";

/**
 * Result of parsing frontmatter from content.
 *
 * @experimental This API is unstable and may change without notice.
 */
export interface FrontmatterResult {
  /** Parsed YAML frontmatter, or undefined if no frontmatter block was found. */
  readonly frontmatter: unknown;
  /** Content body after the frontmatter block, or full content if no frontmatter. */
  readonly body: string;
}

/** Bounded, document-relative failure from parsing a YAML frontmatter block. */
export class FrontmatterParseFailure extends Data.TaggedError("FrontmatterParseFailure")<{
  readonly reason: string;
  readonly line?: number;
  readonly column?: number;
}> {}

export const FRONTMATTER_PARSE_FALLBACK_REASON = "YAML frontmatter could not be parsed";
const FRONTMATTER_PARSE_REASON_MAX_CODE_POINTS = 256;

const boundedReason = (reason: string): string => {
  const codePoints = Array.from(reason);
  if (codePoints.length <= FRONTMATTER_PARSE_REASON_MAX_CODE_POINTS) return reason;
  return `${codePoints.slice(0, FRONTMATTER_PARSE_REASON_MAX_CODE_POINTS - 1).join("")}…`;
};

const parserReason = (error: YAMLParseError): string => {
  const firstLine = error.message.split(/\r?\n/, 1)[0]?.trim() ?? "";
  const withoutLocation = firstLine
    .replace(/\s+at line \d+, column \d+:?$/, "")
    .replace(/^Missing closing ["']quote$/, "Missing closing quote")
    .trim();
  return boundedReason(withoutLocation || FRONTMATTER_PARSE_FALLBACK_REASON);
};

/** Normalize a foreign YAML failure without retaining its raw cause or parser code. */
const normalizeFrontmatterParseFailure = (
  error: unknown,
  documentLineOffset: number,
): FrontmatterParseFailure => {
  if (!(error instanceof YAMLParseError)) {
    return new FrontmatterParseFailure({ reason: FRONTMATTER_PARSE_FALLBACK_REASON });
  }
  const position = error.linePos?.[0];
  if (position === undefined || !Number.isSafeInteger(position.line) || position.line < 1) {
    return new FrontmatterParseFailure({ reason: parserReason(error) });
  }
  const line = position.line + documentLineOffset;
  const column = Number.isSafeInteger(position.col) && position.col > 0 ? position.col : undefined;
  return new FrontmatterParseFailure({
    reason: parserReason(error),
    line,
    ...(column === undefined ? {} : { column }),
  });
};

/** Offsets of a frontmatter block inside its document. */
export interface FrontmatterBoundaries {
  /** Offset of the first YAML character, just after the opening `---` line. */
  readonly yamlStart: number;
  /** Offset of the closing `---` line; the YAML is `[yamlStart, yamlEnd)`. */
  readonly yamlEnd: number;
  /** Offset of the first body character after the closing `---` line. */
  readonly bodyStart: number;
}

/**
 * Locate the frontmatter block: an opening line that is exactly `---` at the
 * start of the document and the next line that is exactly `---`. CRLF line
 * endings are accepted; a line such as `----` or `---x` is not a delimiter.
 * Returns `undefined` when either delimiter is missing.
 */
export const findFrontmatterBoundaries = (content: string): FrontmatterBoundaries | undefined => {
  const opening = /^---\r?\n/u.exec(content);
  if (opening === null) return undefined;
  const yamlStart = opening[0].length;
  const closing = /^---(?:\r?\n|$)/mu.exec(content.slice(yamlStart));
  if (closing === null) return undefined;
  const yamlEnd = yamlStart + closing.index;
  return { yamlStart, yamlEnd, bodyStart: yamlEnd + closing[0].length };
};

/** The grammar's raw mapping or the two diagnostics its public consumers expose. */
export type FrontmatterYaml =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly detail: string; readonly diagnostic: FrontmatterParseFailure };

const parseYaml = (raw: string): FrontmatterYaml => {
  try {
    const value: unknown = YAML.parse(raw);
    return { ok: true, value };
  } catch (cause) {
    return {
      ok: false,
      detail: cause instanceof Error ? cause.message : String(cause),
      // YAML begins immediately after the opening delimiter on line one.
      diagnostic: normalizeFrontmatterParseFailure(cause, 1),
    };
  }
};

export const readFrontmatterYaml = (raw: string, source?: string) =>
  Effect.flatMap(CurrentContentSyntax, (syntax) =>
    syntax.frontmatterYaml(
      raw,
      Effect.sync(() => parseYaml(raw)),
      source,
    ),
  );

const parsedDocument = (yaml: unknown, body: string): FrontmatterResult => ({
  frontmatter: yaml ?? undefined,
  body,
});

/**
 * Parse a document synchronously, throwing a document-relative failure for malformed YAML.
 *
 * @example
 * ```ts
 * import { parseFrontmatterSync } from "@agentxm/extension-content"
 *
 * parseFrontmatterSync("---\nname: review\ndescription: Review code.\n---\nStart here.")
 * ```
 */
export const parseFrontmatterSync = (content: string): FrontmatterResult => {
  const bounds = findFrontmatterBoundaries(content);
  if (bounds === undefined) return parsedDocument(undefined, content);
  const parsed = parseYaml(content.slice(bounds.yamlStart, bounds.yamlEnd));
  if (!parsed.ok) throw parsed.diagnostic;
  return parsedDocument(parsed.value, content.slice(bounds.bodyStart));
};

/**
 * Observe compatible YAML while retaining the caller's own document and failure contract.
 * Malformed YAML fails with FrontmatterParseFailure.
 *
 * @example
 * ```ts
 * import { parseFrontmatterEffect } from "@agentxm/extension-content"
 *
 * parseFrontmatterEffect("---\nname: review\ndescription: Review code.\n---\nStart here.", "SKILL.md")
 * ```
 */
export const parseFrontmatterEffect = (
  content: string,
  source?: string,
): Effect.Effect<FrontmatterResult, FrontmatterParseFailure> =>
  Effect.suspend(() => {
    const bounds = findFrontmatterBoundaries(content);
    if (bounds === undefined) return Effect.succeed(parsedDocument(undefined, content));
    return readFrontmatterYaml(content.slice(bounds.yamlStart, bounds.yamlEnd), source).pipe(
      Effect.flatMap((parsed) =>
        parsed.ok
          ? Effect.succeed(parsedDocument(parsed.value, content.slice(bounds.bodyStart)))
          : Effect.fail(parsed.diagnostic),
      ),
    );
  });
