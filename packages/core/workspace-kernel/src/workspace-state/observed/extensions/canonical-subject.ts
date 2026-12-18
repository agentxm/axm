/**
 * One observed subject for every extension type whose declared, locked and
 * observed layers follow the canonical rules: rules, hooks, knowledge and
 * subagents.
 *
 * Declared rows come from the type's settings map and locked rows from its
 * lockfile map, both read through the type-indexed entry accessors. Observed
 * rows come from the canonical-extensions scanner, plus any extra
 * occurrences the subject module composes in (subagents add agent-dir
 * renderings). The projection policy is the same for every such type, so it
 * is written once here; skills, MCP servers and Packs carry their own rules
 * and stay in their own modules.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import {
  decodeExtensionNameSync,
  type ExtensionName,
} from "@agentxm/extension-model/unstable/extensions/common";
import type { Lockfile } from "../../desired/lockfile/schema.js";
import type { Settings } from "../../desired/settings/schema.js";
import type { LockfileReadError } from "../../desired/lockfile/errors.js";
import type { SettingsReadError } from "../../desired/settings/errors.js";
import {
  lockEntries,
  settingsEntries,
  type LockEntryByType,
  type SettingsEntryByType,
} from "../../workspace/entry-accessors.js";
import type { CanonicalExtensionOccurrence } from "../scanners/types.js";
import type {
  ActivationState,
  WorkspaceExtensionKey,
  MembershipOrigin,
  PackMembershipRef,
  Scope,
} from "../types.js";
import { filterMapOccurrences } from "./observed-helpers.js";
import { canonicalAxmPackageRoot } from "./package-root.js";
import {
  makeProjectedSubjectCells,
  buildWorkspaceRecords,
  projectPackMemberRows,
  type PackMemberBinding,
  type SubjectPolicy,
} from "./projection.js";

export type CanonicalSubjectType = "rule" | "hook" | "knowledge" | "subagent";

// ---------------------------------------------------------------------------
// Payloads
// ---------------------------------------------------------------------------

interface DeclaredExtension<T extends CanonicalSubjectType> {
  readonly name: ExtensionName;
  readonly entry: SettingsEntryByType[T];
}

interface LockedExtension<T extends CanonicalSubjectType> {
  readonly name: ExtensionName;
  readonly lockEntry: LockEntryByType[T];
}

/** The origin of an occurrence found in a canonical package root. */
export interface CanonicalOrigin<T extends CanonicalSubjectType> {
  readonly _tag: `canonical-axm-${T}`;
}

export interface ObservedExtension<
  T extends CanonicalSubjectType,
  TOrigin extends { readonly _tag: string } = CanonicalOrigin<T>,
> {
  readonly key: WorkspaceExtensionKey<T>;
  readonly origin: TOrigin;
  readonly contentRoot: string;
  readonly packageRoot: string | null;
}

interface SubjectPackMember {
  readonly name: ExtensionName;
  readonly providingPack: PackMembershipRef;
}

export interface WorkspaceExtensionRecord<T extends CanonicalSubjectType, TObserved> {
  readonly key: WorkspaceExtensionKey<T>;
  readonly membershipOrigin: MembershipOrigin<DeclaredExtension<T>, SubjectPackMember>;
  readonly activation: ActivationState;
  readonly locked: Option.Option<LockedExtension<T>>;
  readonly observed: ReadonlyArray<TObserved>;
}

interface UnmanagedExtension<T extends CanonicalSubjectType, TObserved> {
  readonly key: WorkspaceExtensionKey<T>;
  readonly observed: TObserved;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface SubjectScopedLoaders {
  readonly settings: Effect.Effect<Option.Option<Settings>, SettingsReadError>;
  readonly lockfile: Effect.Effect<Option.Option<Lockfile>, LockfileReadError>;
}

export interface CanonicalSubjectDeps {
  readonly scope: Scope;
  readonly loaders: SubjectScopedLoaders;
  readonly scanners: {
    readonly canonical: Effect.Effect<ReadonlyArray<CanonicalExtensionOccurrence>>;
  };
}

export interface CanonicalSubjectApi<T extends CanonicalSubjectType, TObserved> {
  readonly declared: Effect.Effect<
    Option.Option<ReadonlyArray<DeclaredExtension<T>>>,
    SettingsReadError
  >;
  readonly locked: Effect.Effect<
    Option.Option<ReadonlyArray<LockedExtension<T>>>,
    LockfileReadError
  >;
  readonly observed: Effect.Effect<ReadonlyArray<TObserved>>;
  readonly records: Effect.Effect<
    ReadonlyArray<WorkspaceExtensionRecord<T, TObserved>>,
    SettingsReadError | LockfileReadError
  >;
  readonly byName: (
    name: string,
  ) => Effect.Effect<
    Option.Option<WorkspaceExtensionRecord<T, TObserved>>,
    SettingsReadError | LockfileReadError
  >;
  readonly declaredByName: (
    name: string,
  ) => Effect.Effect<Option.Option<DeclaredExtension<T>>, SettingsReadError>;
  /** Rows for the Pack-supplied members the desired-state graph bound to this subject. */
  readonly packMemberRows: (
    bindings: ReadonlyArray<PackMemberBinding>,
  ) => Effect.Effect<
    ReadonlyArray<WorkspaceExtensionRecord<T, TObserved>>,
    SettingsReadError | LockfileReadError
  >;
  readonly unmanaged: Effect.Effect<
    ReadonlyArray<UnmanagedExtension<T, TObserved>>,
    SettingsReadError | LockfileReadError
  >;
}

/** The rows the canonical scanner observed for `type`. */
export const canonicalObservations = <T extends CanonicalSubjectType>(
  type: T,
  scope: Scope,
  canonical: Effect.Effect<ReadonlyArray<CanonicalExtensionOccurrence>>,
): Effect.Effect<ReadonlyArray<ObservedExtension<T>>> =>
  canonical.pipe(
    Effect.map((occurrences) =>
      filterMapOccurrences(occurrences, type, (occurrence) => ({
        key: { scope, type, name: occurrence.name },
        origin: { _tag: `canonical-axm-${type}` as const },
        contentRoot: occurrence.contentLocation,
        packageRoot: canonicalAxmPackageRoot(occurrence),
      })),
    ),
  );

const canonicalPolicy = <
  T extends CanonicalSubjectType,
  TObserved extends { readonly key: WorkspaceExtensionKey<T> },
>(
  type: T,
  scope: Scope,
): SubjectPolicy<
  ReadonlyArray<DeclaredExtension<T>>,
  ReadonlyArray<LockedExtension<T>>,
  ReadonlyArray<TObserved>,
  SubjectPackMember,
  WorkspaceExtensionRecord<T, TObserved>,
  UnmanagedExtension<T, TObserved>
> => ({
  declaredEntries: (declared) => declared,
  declaredName: (entry) => entry.name,
  declaredActivation: (entry) => (entry.entry.enabled === false ? "disabled" : "enabled"),
  declaresAcquisition: (entry) => entry.entry.source !== undefined,
  lockedEntries: (locked) => locked,
  lockedName: (entry) => entry.name,
  observedEntries: (observed) => observed,
  observedName: (entry) => entry.key.name,
  packMember: ({ name, pack }) => ({ name, providingPack: pack }),
  observationsForRecord: (name, observed) => observed.filter((entry) => entry.key.name === name),
  notClaimedBySubjectPolicy: () => true,
  buildWorkspaceRecord: (input) => ({
    key: { scope, type, name: input.name },
    membershipOrigin: input.membershipOrigin,
    activation: input.activation,
    locked: input.locked,
    observed: input.observed,
  }),
  buildUnmanagedRow: (entry) => ({
    key: { scope, type, name: entry.key.name },
    observed: entry,
  }),
});

/**
 * Combine one type's declarations, locks and observations. Derived reads
 * share one in-flight execution per scope.
 */
export const makeCanonicalSubjectApi = <
  T extends CanonicalSubjectType,
  TObserved extends { readonly key: WorkspaceExtensionKey<T> },
>(
  type: T,
  deps: {
    readonly scope: Scope;
    readonly loaders: SubjectScopedLoaders;
    readonly observed: Effect.Effect<ReadonlyArray<TObserved>>;
  },
): Effect.Effect<CanonicalSubjectApi<T, TObserved>> =>
  Effect.gen(function* () {
    const { scope, loaders, observed } = deps;
    const declared = loaders.settings.pipe(
      Effect.map(
        Option.map((settings) =>
          Object.entries(settingsEntries[type].entries(settings)).map(
            ([name, entry]): DeclaredExtension<T> => ({
              name: decodeExtensionNameSync(name),
              entry,
            }),
          ),
        ),
      ),
    );
    const locked = loaders.lockfile.pipe(
      Effect.map(
        Option.map((lockfile) =>
          Object.entries(lockEntries[type].entries(lockfile)).map(
            ([name, lockEntry]): LockedExtension<T> => ({
              name: decodeExtensionNameSync(name),
              lockEntry,
            }),
          ),
        ),
      ),
    );

    const policy = canonicalPolicy<T, TObserved>(type, scope);
    const project = yield* Effect.cached(
      buildWorkspaceRecords({ declared, locked, observed, policy }),
    );

    return {
      ...makeProjectedSubjectCells({ declared, locked, observed, project }),
      packMemberRows: (bindings) =>
        projectPackMemberRows({ bindings, declared, locked, observed, policy }),
    } satisfies CanonicalSubjectApi<T, TObserved>;
  });
