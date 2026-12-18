/**
 * Combine declarations, lockfile entries and observations by local name.
 * Direct membership takes precedence even when the extension is disabled.
 * The desired-state graph determines pack membership and activation. Its
 * bindings supply the remaining records, including members with no observed
 * files or lockfile entry.
 */

import * as Array from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { ExtensionName } from "@agentxm/extension-model/unstable/extensions/common";
import type { LockfileReadError } from "../../desired/lockfile/errors.js";
import type { SettingsReadError } from "../../desired/settings/errors.js";
import type { ActivationState, MembershipOrigin, PackMembershipRef } from "../types.js";
import { findByName, type RowWithKey } from "./indexByName.js";

// ---------------------------------------------------------------------------
// Per-subject opaque entry aliases
// ---------------------------------------------------------------------------

/**
 * One entry within a subject's `declared` payload. The shape is opaque to the
 * helper; the policy callbacks bridge to subject internals.
 */
export type TDeclaredEntry<TDeclared> = TDeclared extends ReadonlyArray<infer E> ? E : TDeclared;

/** One entry within a subject's `locked` payload. */
type TLockedEntry<TLocked> = TLocked extends ReadonlyArray<infer E> ? E : TLocked;

/** One observed occurrence within a subject's `observed` payload. */
type TObservedEntry<TObserved> = TObserved extends ReadonlyArray<infer E> ? E : TObserved;

// ---------------------------------------------------------------------------
// Pack-member bindings
// ---------------------------------------------------------------------------

/**
 * One Pack-supplied member as the desired-state graph decided it: the Pack
 * that supplies it and whether it is active once every origin and preference
 * has had its say.
 */
export interface PackMemberBinding {
  readonly name: ExtensionName;
  readonly pack: PackMembershipRef;
  readonly enabled: boolean;
}

// ---------------------------------------------------------------------------
// Subject policy contract
// ---------------------------------------------------------------------------

/**
 * Subject-specific policy callbacks the projection helper requires.
 */
export interface SubjectPolicy<TDeclared, TLocked, TObserved, TPackMember, TRecord, TUnmanaged> {
  /** Iterate the subject's declared entries from a decoded `declared` payload. */
  readonly declaredEntries: (declared: TDeclared) => ReadonlyArray<TDeclaredEntry<TDeclared>>;

  /** Extract the subject name from a declared entry. */
  readonly declaredName: (entry: TDeclaredEntry<TDeclared>) => string;

  /**
   * Activation state derived from a declared entry.
   */
  readonly declaredActivation: (entry: TDeclaredEntry<TDeclared>) => ActivationState;

  /**
   * Whether a declared entry declares acquisition.
   *
   * A source-less entry configures a member some Pack supplies. It is not an
   * independent installation, so it produces no direct row — it only adjusts
   * the pack-member row that already exists.
   */
  readonly declaresAcquisition: (entry: TDeclaredEntry<TDeclared>) => boolean;

  /** Iterate the subject's locked entries from a decoded `locked` payload. */
  readonly lockedEntries: (locked: TLocked) => ReadonlyArray<TLockedEntry<TLocked>>;

  /** Extract the subject name from a locked entry. */
  readonly lockedName: (entry: TLockedEntry<TLocked>) => string;

  /** Iterate the subject's observed occurrences from an `observed` payload. */
  readonly observedEntries: (observed: TObserved) => ReadonlyArray<TObservedEntry<TObserved>>;

  /** Extract the subject name from an observed occurrence. */
  readonly observedName: (entry: TObservedEntry<TObserved>) => string;

  /** The member entry a Pack-supplied row carries, from the binding the graph decided. */
  readonly packMember: (binding: PackMemberBinding) => TPackMember;

  /** Filter observed occurrences to those that match the record name. */
  readonly observationsForRecord: (
    name: string,
    observed: ReadonlyArray<TObservedEntry<TObserved>>,
  ) => ReadonlyArray<TObservedEntry<TObserved>>;

  /**
   * Subject-policy filter for unmanaged observed occurrences. Returns `true` if
   * the occurrence is NOT claimed by subject-specific policy.
   */
  readonly notClaimedBySubjectPolicy: (entry: TObservedEntry<TObserved>) => boolean;

  /** Build a subject workspace record from the assembled facts. */
  readonly buildWorkspaceRecord: (
    input: WorkspaceRecordInput<TDeclared, TLocked, TObserved, TPackMember>,
  ) => TRecord;

  /** Build a subject unmanaged row from one observed occurrence. */
  readonly buildUnmanagedRow: (entry: TObservedEntry<TObserved>) => TUnmanaged;
}

/**
 * Input passed to `buildWorkspaceRecord`. Carries everything the subject needs
 * to construct its workspace record.
 */
interface WorkspaceRecordInput<TDeclared, TLocked, TObserved, TPackMember> {
  readonly name: string;
  readonly membershipOrigin: MembershipOrigin<TDeclaredEntry<TDeclared>, TPackMember>;
  readonly activation: ActivationState;
  readonly locked: Option.Option<TLockedEntry<TLocked>>;
  readonly observed: ReadonlyArray<TObservedEntry<TObserved>>;
}

// ---------------------------------------------------------------------------
// Helper input / output
// ---------------------------------------------------------------------------

/** The three source layers one subject reads, and the policy that names them. */
export interface SubjectProjectionInput<
  TDeclared,
  TLocked,
  TObserved,
  TPackMember,
  TRecord,
  TUnmanaged,
> {
  readonly declared: Effect.Effect<Option.Option<TDeclared>, SettingsReadError>;
  readonly locked: Effect.Effect<Option.Option<TLocked>, LockfileReadError>;
  readonly observed: Effect.Effect<TObserved>;
  readonly policy: SubjectPolicy<TDeclared, TLocked, TObserved, TPackMember, TRecord, TUnmanaged>;
}

export interface WorkspaceRecordsResult<TRecord, TUnmanaged> {
  readonly records: ReadonlyArray<TRecord>;
  readonly unmanaged: ReadonlyArray<TUnmanaged>;
}

export const makeProjectedSubjectCells = <
  TDeclaredEntry extends { readonly name: string },
  TDeclared extends ReadonlyArray<TDeclaredEntry>,
  TLocked,
  TObserved,
  TRecord extends RowWithKey,
  TUnmanaged,
>(args: {
  readonly declared: Effect.Effect<Option.Option<TDeclared>, SettingsReadError>;
  readonly locked: Effect.Effect<Option.Option<TLocked>, LockfileReadError>;
  readonly observed: Effect.Effect<TObserved>;
  readonly project: Effect.Effect<
    WorkspaceRecordsResult<TRecord, TUnmanaged>,
    SettingsReadError | LockfileReadError
  >;
}) => ({
  declared: args.declared,
  locked: args.locked,
  observed: args.observed,
  records: args.project.pipe(Effect.map((out) => out.records)),
  byName: (name: string) => args.project.pipe(Effect.map((out) => findByName(out.records, name))),
  declaredByName: (name: string) =>
    args.declared.pipe(
      Effect.map((opt) =>
        Option.flatMap(opt, (rows) =>
          Option.fromUndefinedOr(rows.find((row) => row.name === name)),
        ),
      ),
    ),
  unmanaged: args.project.pipe(Effect.map((out) => out.unmanaged)),
});

// ---------------------------------------------------------------------------
// Source layers
// ---------------------------------------------------------------------------

/**
 * Read the three layers into per-name lookups. Invalid persisted authority
 * fails the read instead of being treated as absent, and first-wins
 * deduplication keeps the projection deterministic.
 */
const readSubjectLayers = <TDeclared, TLocked, TObserved, TPackMember, TRecord, TUnmanaged>(
  input: SubjectProjectionInput<TDeclared, TLocked, TObserved, TPackMember, TRecord, TUnmanaged>,
) =>
  Effect.gen(function* () {
    const { policy } = input;
    const declaredOpt = yield* input.declared;
    const lockedOpt = yield* input.locked;
    const observedPayload = yield* input.observed;
    const emptyDeclared: ReadonlyArray<TDeclaredEntry<TDeclared>> = [];
    const emptyLocked: ReadonlyArray<TLockedEntry<TLocked>> = [];
    const declaredEntries = Option.match(declaredOpt, {
      onNone: () => emptyDeclared,
      onSome: (d) => policy.declaredEntries(d),
    });
    const lockedEntries = Option.match(lockedOpt, {
      onNone: () => emptyLocked,
      onSome: (r) => policy.lockedEntries(r),
    });
    return {
      declaredByName: dedupeFirstByName(declaredEntries, policy.declaredName),
      lockedByName: dedupeFirstByName(lockedEntries, policy.lockedName),
      observedEntries: policy.observedEntries(observedPayload),
    };
  });

// ---------------------------------------------------------------------------
// Public helpers
// ---------------------------------------------------------------------------

/**
 * Combine declarations, locks and observations into direct records and unmanaged rows.
 *
 * Only a declared entry that acquires produces a workspace record. A disabled
 * direct row still claims its observed occurrences, so they are never reported
 * as unmanaged.
 */
export const buildWorkspaceRecords = <
  TDeclared,
  TLocked,
  TObserved,
  TPackMember,
  TRecord,
  TUnmanaged,
>(
  input: SubjectProjectionInput<TDeclared, TLocked, TObserved, TPackMember, TRecord, TUnmanaged>,
): Effect.Effect<
  WorkspaceRecordsResult<TRecord, TUnmanaged>,
  SettingsReadError | LockfileReadError
> =>
  Effect.gen(function* () {
    const { policy } = input;
    const { declaredByName, lockedByName, observedEntries } = yield* readSubjectLayers(input);

    interface NamedRow {
      readonly name: string;
      readonly row: TRecord;
    }
    const direct: ReadonlyArray<NamedRow> = Array.getSomes(
      Array.fromIterable(declaredByName.entries()).map(([name, entry]) => {
        // A configuration-only entry acquires nothing, so it is not a route.
        if (!policy.declaresAcquisition(entry)) return Option.none<NamedRow>();
        const row = policy.buildWorkspaceRecord({
          name,
          membershipOrigin: { _tag: "direct", declared: entry },
          activation: policy.declaredActivation(entry),
          locked: Option.fromUndefinedOr(lockedByName.get(name)),
          observed: policy.observationsForRecord(name, observedEntries),
        });
        return Option.some({ name, row });
      }),
    );
    const namedRecords = [...direct].sort((a, b) => a.name.localeCompare(b.name));
    const recordNames: ReadonlySet<string> = new Set(namedRecords.map((r) => r.name));

    const unmanaged: ReadonlyArray<TUnmanaged> = Array.getSomes(
      observedEntries.map((entry) => {
        const name = policy.observedName(entry);
        if (recordNames.has(name)) return Option.none<TUnmanaged>();
        if (!policy.notClaimedBySubjectPolicy(entry)) return Option.none<TUnmanaged>();
        return Option.some(policy.buildUnmanagedRow(entry));
      }),
    );

    return {
      records: namedRecords.map((r) => r.row),
      unmanaged,
    } satisfies WorkspaceRecordsResult<TRecord, TUnmanaged>;
  });

/**
 * Shape the rows of the Pack-supplied members the graph bound for this
 * subject. A member a declared entry also acquires has a direct row already,
 * so it produces no member row; every other binding becomes one row carrying
 * the activation the graph decided.
 */
export const projectPackMemberRows = <
  TDeclared,
  TLocked,
  TObserved,
  TPackMember,
  TRecord,
  TUnmanaged,
>(
  input: SubjectProjectionInput<TDeclared, TLocked, TObserved, TPackMember, TRecord, TUnmanaged> & {
    readonly bindings: ReadonlyArray<PackMemberBinding>;
  },
): Effect.Effect<ReadonlyArray<TRecord>, SettingsReadError | LockfileReadError> =>
  Effect.gen(function* () {
    const { policy } = input;
    const { declaredByName, lockedByName, observedEntries } = yield* readSubjectLayers(input);
    const seen = new Set<string>();
    return [...input.bindings]
      .sort((left, right) => left.name.localeCompare(right.name))
      .flatMap((binding) => {
        const name = binding.name;
        if (seen.has(name)) return [];
        seen.add(name);
        const declaredEntry = declaredByName.get(name);
        if (declaredEntry !== undefined && policy.declaresAcquisition(declaredEntry)) return [];
        return [
          policy.buildWorkspaceRecord({
            name,
            membershipOrigin: {
              _tag: "pack-member",
              member: policy.packMember(binding),
              pack: binding.pack,
            },
            activation: binding.enabled ? "enabled" : "disabled",
            locked: Option.fromUndefinedOr(lockedByName.get(name)),
            observed: policy.observationsForRecord(name, observedEntries),
          }),
        ];
      });
  });

/**
 * Build a name-indexed read-only map, keeping the first occurrence per name.
 * Subsequent entries with the same name are dropped; the original input order
 * determines which one wins. Pure helper used to dedupe declared/locked
 * entry arrays.
 */
const dedupeFirstByName = <Entry>(
  entries: ReadonlyArray<Entry>,
  nameOf: (entry: Entry) => string,
): ReadonlyMap<string, Entry> =>
  entries.reduce<Map<string, Entry>>((acc, entry) => {
    const name = nameOf(entry);
    if (acc.has(name)) return acc;
    const next = new Map(acc);
    next.set(name, entry);
    return next;
  }, new Map<string, Entry>());
