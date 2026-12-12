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
 * A Pack-member configuration entry carries preferences only: it is no
 * dependency root, contributes no constraint, and is never a unit an install
 * or update sweep schedules. Acquisition enumeration asks for this list so a
 * preference can never be mistaken for intent to acquire.
 */
export type AcquisitionEntry<TEntry> = Exclude<TEntry, { readonly kind: "configuration" }>;

const isAcquisitionEntry = <TEntry extends ConfiguredEntryAcquisitionState>(
  entry: TEntry,
): entry is AcquisitionEntry<TEntry> => entry.kind !== "configuration";

/**
 * Enumerate enabled or retained acquisition entries, excluding preference-only Pack member
 * configuration.
 */
export const acquisitionConfiguredEntries = <TEntry extends ConfiguredEntryAcquisitionState>(
  entries: Readonly<Record<string, TEntry>>,
  retainedNames: ReadonlySet<string> = new Set(),
): ReadonlyArray<readonly [string, AcquisitionEntry<TEntry>]> =>
  Object.entries(entries)
    .filter(([name, entry]) => isConfiguredEntryEnabled(entry) || retainedNames.has(name))
    .flatMap(([name, entry]) => (isAcquisitionEntry(entry) ? [[name, entry] as const] : []));
