/**
 * The version entries of a package's root `CHANGELOG.md`: which headings name
 * a released version and which lines each entry spans. Only versions and line
 * numbers leave this module; no entry text does.
 */

import { SEMVER_PATTERN } from "@agentxm/extension-model/unstable/version-constraints";

import { markdownHeadings } from "../markdown/headings.js";

export interface ChangelogEntry {
  /** The version, exactly as written. */
  readonly version: string;
  /** The heading's source level, 1 to 6. */
  readonly level: number;
  /** One-based line of the heading. */
  readonly line: number;
  /** One-based line of the entry's last line. */
  readonly endLine: number;
}

export interface ChangelogEntries {
  /** The shallowest heading level with a version heading, or null. */
  readonly entryLevel: number | null;
  /** Version headings at the entry level, in document order. */
  readonly entries: ReadonlyArray<ChangelogEntry>;
}

const DATED_SUFFIX =
  /^[ \t]+(?:—[ \t]+\d{4}-\d{2}-\d{2}|\(\d{4}-\d{2}-\d{2}\)|-[ \t]+\d{4}-\d{2}-\d{2})$/u;

/**
 * The version a heading's text leads with, or null when it is not one. The
 * text is a semantic version, optionally in brackets, followed by nothing, an
 * em dash and a date, a parenthesised date, or a hyphen and a date. Raw
 * source (`[0.3.0] - 2025-01-02`) and rendered text (`0.3.0 - 2025-01-02`)
 * both qualify.
 *
 * @example
 * ```ts
 * import { entryVersionFromHeadingText } from "@agentxm/extension-content/changelog"
 *
 * entryVersionFromHeadingText("0.4.0 — 2026-11-14") // "0.4.0"
 * entryVersionFromHeadingText("Candidate 0.2.0") // null
 * ```
 */
export const entryVersionFromHeadingText = (text: string): string | null => {
  const trimmed = text.trim();
  const bracketed = trimmed.startsWith("[");
  const tokenEnd = bracketed ? trimmed.indexOf("]") : trimmed.search(/[ \t]/u);
  if (bracketed && tokenEnd === -1) return null;
  const version = bracketed
    ? trimmed.slice(1, tokenEnd)
    : tokenEnd === -1
      ? trimmed
      : trimmed.slice(0, tokenEnd);
  const suffix = tokenEnd === -1 ? "" : trimmed.slice(bracketed ? tokenEnd + 1 : tokenEnd);
  if (!SEMVER_PATTERN.test(version)) return null;
  return suffix.length === 0 || DATED_SUFFIX.test(suffix) ? version : null;
};

/** The number of lines a document has, not counting the empty one after a final newline. */
const lineCount = (markdown: string): number => {
  const lines = markdown.split(/\r?\n/u).length;
  return /\r?\n$/u.test(markdown) ? lines - 1 : lines;
};

/**
 * The version entries of a changelog. The entry level is the shallowest
 * heading level at which any heading leads with a version, and the entries are
 * the headings at that level that do. An entry ends on the line before the
 * next heading at the entry level or shallower, or at the end of the document.
 * Headings in fenced or indented code are not headings; setext headings are.
 * Versions are kept exactly as written, so `1.10.0` and `11.0.0` stay distinct.
 *
 * @example
 * ```ts
 * import { parseChangelogEntries } from "@agentxm/extension-content/changelog"
 *
 * parseChangelogEntries("# Changelog\n\n## 0.2.0\n\n## 0.1.0\n").entries.map(({ version }) => version)
 * // ["0.2.0", "0.1.0"]
 * ```
 */
export const parseChangelogEntries = (markdown: string): ChangelogEntries => {
  const headings = markdownHeadings(markdown).map((heading) => ({
    ...heading,
    version: entryVersionFromHeadingText(heading.text),
  }));
  const entryLevel = headings.reduce<number | null>(
    (shallowest, { level, version }) =>
      version === null || (shallowest !== null && shallowest <= level) ? shallowest : level,
    null,
  );
  if (entryLevel === null) return { entryLevel, entries: [] };
  const last = lineCount(markdown);
  const entries = headings.flatMap(({ level, line, version }, index): Array<ChangelogEntry> => {
    if (version === null || level !== entryLevel) return [];
    const next = headings.slice(index + 1).find((heading) => heading.level <= entryLevel);
    return [{ version, level, line, endLine: next === undefined ? last : next.line - 1 }];
  });
  return { entryLevel, entries };
};
