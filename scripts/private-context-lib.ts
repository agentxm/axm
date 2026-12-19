/**
 * What counts as private coordination context in a public artifact: the
 * private tracker workspace, the private platform repository, and private
 * tracker identifiers. The tracked-content specification and the commit
 * history check share this one definition. Everything is joined at runtime so
 * this module never matches itself.
 */

/** Substrings naming the private tracker workspace and platform repository. */
export const PRIVATE_CONTEXT_MARKERS: readonly string[] = [
  ["linear.app", "agentxm"].join("/"),
  ["github.com", "agentxm", "agentxm-internal"].join("/"),
];

/** The private tracker's identifier prefix. */
export const TRACKER_PREFIX = ["A", "XM"].join("");

/**
 * A private tracker identifier, as a pattern both JavaScript and Git's
 * extended regular expressions accept. It carries no word boundaries, so an
 * identifier embedded in a longer token still counts.
 */
export const TRACKER_IDENTIFIER_PATTERN = `${TRACKER_PREFIX}-[0-9]+`;

/** Every private tracker identifier in `text`, in order of appearance. */
export const trackerIdentifiers = (text: string): readonly string[] =>
  text.match(new RegExp(TRACKER_IDENTIFIER_PATTERN, "gu")) ?? [];

/** Whether `text` references any private coordination context. */
export const referencesPrivateContext = (text: string): boolean =>
  trackerIdentifiers(text).length > 0 ||
  PRIVATE_CONTEXT_MARKERS.some((marker) => text.includes(marker));
