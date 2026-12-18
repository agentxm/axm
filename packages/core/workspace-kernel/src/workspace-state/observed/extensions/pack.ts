/**
 * Packs can only be declared directly. Other packs cannot contribute them.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import {
  decodeExtensionNameSync,
  parseExtensionFqnParts,
  type ExtensionName,
} from "@agentxm/extension-model/unstable/extensions/common";
import type { PackLockEntry, Lockfile } from "../../desired/lockfile/schema.js";
import type { PackEntry, Settings } from "../../desired/settings/schema.js";
import type { LockfileReadError } from "../../desired/lockfile/errors.js";
import type { SettingsReadError } from "../../desired/settings/errors.js";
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
  type SubjectPolicy,
} from "./projection.js";

// ---------------------------------------------------------------------------
// Detection origin
// ---------------------------------------------------------------------------

type PackDetectionOrigin = { readonly _tag: "canonical-axm-pack" };

// ---------------------------------------------------------------------------
// Payloads
// ---------------------------------------------------------------------------

interface DeclaredPack {
  readonly name: ExtensionName;
  readonly entry: PackEntry;
}
type DeclaredPacks = ReadonlyArray<DeclaredPack>;

/** Locked Pack carrying the accepted external-resolution row verbatim. */
interface LockedPack {
  readonly keyName: string;
  readonly name: ExtensionName;
  readonly lockEntry: PackLockEntry;
}
type LockedPacks = ReadonlyArray<LockedPack>;

export interface ObservedPack {
  readonly key: WorkspaceExtensionKey<"pack">;
  readonly origin: PackDetectionOrigin;
  readonly contentRoot: string;
  readonly packageRoot: string | null;
}
type ObservedPacks = ReadonlyArray<ObservedPack>;

/**
 * The member shape the shared projection helper type-parameters. Packs are
 * never members of other Packs, so no row ever carries one.
 */
interface PackPackMember {
  readonly name: ExtensionName;
  readonly providingPack: PackMembershipRef;
}

/**
 * The shared builder emits only direct records for packs.
 */
export interface WorkspacePackRecord {
  readonly key: WorkspaceExtensionKey<"pack">;
  readonly membershipOrigin: MembershipOrigin<DeclaredPack, PackPackMember>;
  readonly activation: ActivationState;
  readonly locked: Option.Option<LockedPack>;
  readonly observed: ReadonlyArray<ObservedPack>;
}

interface UnmanagedPack {
  readonly key: WorkspaceExtensionKey<"pack">;
  readonly observed: ObservedPack;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const declaredFromSettings = (settings: Settings): DeclaredPacks => {
  if (settings.packs === undefined) return [];
  return Object.entries(settings.packs).map(([name, entry]) => ({
    name: decodeExtensionNameSync(name),
    entry,
  }));
};

const lockedFromLockfile = (lockfile: Lockfile): LockedPacks => {
  if (lockfile.packs === undefined) return [];
  return Object.entries(lockfile.packs).map(([keyName, lockEntry]) => {
    const parsed = parseExtensionFqnParts(keyName);
    return {
      keyName,
      name: parsed?.name ?? decodeExtensionNameSync(keyName),
      lockEntry,
    };
  });
};

const canonicalToObserved = (occ: CanonicalExtensionOccurrence, scope: Scope): ObservedPack => {
  const packageRoot = canonicalAxmPackageRoot(occ);
  return {
    key: { scope, type: "pack", name: occ.name },
    origin: { _tag: "canonical-axm-pack" },
    contentRoot: occ.contentLocation,
    packageRoot,
  };
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

interface PackScopedLoaders {
  readonly settings: Effect.Effect<Option.Option<Settings>, SettingsReadError>;
  readonly lockfile: Effect.Effect<Option.Option<Lockfile>, LockfileReadError>;
}

interface PackScanners {
  readonly canonical: Effect.Effect<ReadonlyArray<CanonicalExtensionOccurrence>>;
}

export interface PackExtensionsApiDeps {
  readonly scope: Scope;
  readonly loaders: PackScopedLoaders;
  readonly scanners: PackScanners;
}

export interface PackExtensionsApi {
  readonly declared: Effect.Effect<Option.Option<DeclaredPacks>, SettingsReadError>;
  readonly locked: Effect.Effect<Option.Option<LockedPacks>, LockfileReadError>;
  readonly observed: Effect.Effect<ObservedPacks>;
  readonly records: Effect.Effect<
    ReadonlyArray<WorkspacePackRecord>,
    SettingsReadError | LockfileReadError
  >;
  readonly byName: (
    name: string,
  ) => Effect.Effect<Option.Option<WorkspacePackRecord>, SettingsReadError | LockfileReadError>;
  readonly declaredByName: (
    name: string,
  ) => Effect.Effect<Option.Option<DeclaredPack>, SettingsReadError>;
  readonly unmanaged: Effect.Effect<
    ReadonlyArray<UnmanagedPack>,
    SettingsReadError | LockfileReadError
  >;
}

const packPolicy = (
  scope: Scope,
): SubjectPolicy<
  DeclaredPacks,
  LockedPacks,
  ObservedPacks,
  PackPackMember,
  WorkspacePackRecord,
  UnmanagedPack
> => ({
  declaredEntries: (d) => d,
  declaredName: (e) => e.name,
  declaredActivation: (entry) => (entry.entry.enabled === false ? "disabled" : "enabled"),
  // A Pack is always declared; it is never supplied by another Pack.
  declaresAcquisition: () => true,
  lockedEntries: (r) => r,
  lockedName: (e) => e.name,
  observedEntries: (a) => a,
  observedName: (e) => e.key.name,
  // A Pack is never another Pack's member, so no binding ever reaches this.
  packMember: ({ name, pack }) => ({ name, providingPack: pack }),
  observationsForRecord: (name, observed) => observed.filter((a) => a.key.name === name),
  notClaimedBySubjectPolicy: () => true,
  buildWorkspaceRecord: (input) => ({
    key: { scope, type: "pack", name: input.name },
    membershipOrigin: input.membershipOrigin,
    activation: input.activation,
    locked: input.locked,
    observed: input.observed,
  }),
  buildUnmanagedRow: (entry) => ({
    key: { scope, type: "pack", name: entry.key.name },
    observed: entry,
  }),
});

/**
 * Build the pack subject API. Returns an `Effect` because the projection
 * cell is wrapped in `Effect.cached` so the four derived cells share one
 * in-flight execution per scope, mirroring `state.ts`.
 */
export const makePackExtensionsApi = (
  deps: PackExtensionsApiDeps,
): Effect.Effect<PackExtensionsApi> =>
  Effect.gen(function* () {
    const { scope, loaders, scanners } = deps;

    const declared: PackExtensionsApi["declared"] = loaders.settings.pipe(
      Effect.map((opt) => Option.map(opt, declaredFromSettings)),
    );
    const locked: PackExtensionsApi["locked"] = loaders.lockfile.pipe(
      Effect.map((opt) => Option.map(opt, lockedFromLockfile)),
    );
    const observed: PackExtensionsApi["observed"] = Effect.gen(function* () {
      const canonical = yield* scanners.canonical;
      return filterMapOccurrences(canonical, "pack", (occ) => canonicalToObserved(occ, scope));
    });

    const project = yield* Effect.cached(
      buildWorkspaceRecords({
        declared,
        locked,
        observed,
        policy: packPolicy(scope),
      }),
    );

    return makeProjectedSubjectCells({
      declared,
      locked,
      observed,
      project,
    }) satisfies PackExtensionsApi;
  });
