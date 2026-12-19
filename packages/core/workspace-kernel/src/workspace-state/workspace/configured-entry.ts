/**
 * Shared helpers for configured extension entries.
 *
 * @experimental This API is unstable and may change without notice.
 */

export interface ConfiguredEntryEnabledState {
  /** Omitted on a Pack-member configuration entry that inherits activation. */
  readonly enabled?: boolean | undefined;
}

/** A configuration-only entry that omits `enabled` inherits an active member. */
const isConfiguredEntryEnabled = (entry: ConfiguredEntryEnabledState): boolean =>
  entry.enabled !== false;

/** Enumerate active entries in declaration order, treating inherited activation as enabled. */
export const enabledConfiguredEntries = <TEntry extends ConfiguredEntryEnabledState>(
  entries: Readonly<Record<string, TEntry>>,
): ReadonlyArray<readonly [string, TEntry]> =>
  Object.entries(entries).filter(([, entry]) => isConfiguredEntryEnabled(entry));

/** An entry that declares acquisition: it names a source the workspace resolves. */
export interface ConfiguredEntryAcquisitionState extends ConfiguredEntryEnabledState {
  readonly kind?: "sourced" | "inline" | "configuration" | undefined;
}

/**
 * The enabled entries that declare acquisition.
 *
 * Pack-member preferences and inline MCP connections are configuration.
 * Neither declares a source for a package operation to acquire.
 */
export type AcquisitionEntry<TEntry> = Exclude<
  TEntry,
  { readonly kind: "configuration" | "inline" }
>;

const isAcquisitionEntry = <TEntry extends ConfiguredEntryAcquisitionState>(
  entry: TEntry,
): entry is AcquisitionEntry<TEntry> => entry.kind !== "configuration" && entry.kind !== "inline";

/**
 * Enumerate enabled or retained acquisition entries.
 */
export const acquisitionConfiguredEntries = <TEntry extends ConfiguredEntryAcquisitionState>(
  entries: Readonly<Record<string, TEntry>>,
  retainedNames: ReadonlySet<string> = new Set(),
): ReadonlyArray<readonly [string, AcquisitionEntry<TEntry>]> =>
  Object.entries(entries)
    .filter(([name, entry]) => isConfiguredEntryEnabled(entry) || retainedNames.has(name))
    .flatMap(([name, entry]) => (isAcquisitionEntry(entry) ? [[name, entry] as const] : []));
