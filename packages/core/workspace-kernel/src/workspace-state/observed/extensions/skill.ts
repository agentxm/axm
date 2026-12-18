/**
 * A skill record combines its membership and activation with an optional lock
 * and any occurrences in package roots and agent skill directories.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { ConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import {
  decodeExtensionNameSync,
  type ExtensionName,
} from "@agentxm/extension-model/unstable/extensions/common";
import type { Lockfile, SkillLockEntry } from "../../desired/lockfile/schema.js";
import type { Settings, SkillEntry } from "../../desired/settings/schema.js";
import type { LockfileReadError } from "../../desired/lockfile/errors.js";
import type { SettingsReadError } from "../../desired/settings/errors.js";
import type { AgentDirOccurrence, CanonicalExtensionOccurrence } from "../scanners/types.js";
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

// ---------------------------------------------------------------------------
// Skill detection origin (subject-owned)
// ---------------------------------------------------------------------------

/**
 * Subject-specific origin discriminator for an `ObservedSkill`. Mirrors the spec
 * scenarios that distinguish canonical AXM, external AXM, and agent-rendered
 * skill directories.
 */
type SkillDetectionOrigin =
  | { readonly _tag: "canonical-axm-skill" }
  | { readonly _tag: "external-axm-skill" }
  | { readonly _tag: "agent-skill-dir"; readonly agentId: ConfigurableAgentId };

// ---------------------------------------------------------------------------
// Payload types
// ---------------------------------------------------------------------------

/**
 * One declared skill entry. Wraps the raw settings entry without re-shaping
 * fields; `name` is lifted out for ergonomic lookup.
 */
interface DeclaredSkill {
  readonly name: ExtensionName;
  readonly entry: SkillEntry;
}

/** Decoded skills declared in `axm.json`. */
type DeclaredSkills = ReadonlyArray<DeclaredSkill>;

/** One locked skill entry from the lockfile, wrapping the raw lock entry. */
interface LockedSkill {
  readonly name: ExtensionName;
  readonly lockEntry: SkillLockEntry;
}

/** Decoded skills locked in the lockfile. */
type LockedSkills = ReadonlyArray<LockedSkill>;

/**
 * One observable skill materialization. Carries the subject-specific origin
 * plus skill-specific facts:
 *
 * - `contentRoot` — the directory containing the rendered skill (the same
 *   value as the underlying scanner's `contentLocation`);
 * - `sourcePath` — absolute path to the canonical content file inside
 *   `contentRoot` (`SKILL.md`); equal to `null` if the file does not exist;
 * - `packageRoot` — for canonical/external AXM, the registry-publish package
 *   root (parent of `src/<name>/`); `null` for agent-rendered skills;
 * - `hasSkillMd` — convenience boolean derived from `sourcePath`.
 */
export interface ObservedSkill {
  readonly key: WorkspaceExtensionKey<"skill">;
  readonly origin: SkillDetectionOrigin;
  readonly contentRoot: string;
  readonly sourcePath: string | null;
  readonly packageRoot: string | null;
  readonly hasSkillMd: boolean;
}

/** Observed skills payload — array of observed materialization occurrences. */
type ObservedSkills = ReadonlyArray<ObservedSkill>;

// ---------------------------------------------------------------------------
// Read-model rows
// ---------------------------------------------------------------------------

/** A skill included through a pack. */
interface SkillPackMember {
  readonly name: ExtensionName;
  readonly providingPack: PackMembershipRef;
}

/** A workspace skill can be missing from disk or absent from the lockfile. */
export interface WorkspaceSkillRecord {
  readonly key: WorkspaceExtensionKey<"skill">;
  readonly membershipOrigin: MembershipOrigin<DeclaredSkill, SkillPackMember>;
  readonly activation: ActivationState;
  readonly locked: Option.Option<LockedSkill>;
  readonly observed: ReadonlyArray<ObservedSkill>;
}

/** Unmanaged skill row — one observed occurrence not attached to a workspace record. */
interface UnmanagedSkill {
  readonly key: WorkspaceExtensionKey<"skill">;
  readonly observed: ObservedSkill;
}

// ---------------------------------------------------------------------------
// Helpers — declared / locked / observed normalization
// ---------------------------------------------------------------------------

const declaredFromSettings = (settings: Settings): DeclaredSkills => {
  if (settings.skills === undefined) return [];
  return Object.entries(settings.skills).map(([name, entry]) => ({
    name: decodeExtensionNameSync(name),
    entry,
  }));
};

const lockedFromLockfile = (lockfile: Lockfile): LockedSkills => {
  if (lockfile.skills === undefined) return [];
  return Object.entries(lockfile.skills).map(([name, lockEntry]) => ({
    name: decodeExtensionNameSync(name),
    lockEntry,
  }));
};

const canonicalToObservedSkill = (
  occ: CanonicalExtensionOccurrence,
  scope: Scope,
): ObservedSkill => {
  const isExternal = occ.origin === "external-axm";
  // canonical-axm contentLocation ends in `<package>/src` for authored and
  // owner-qualified packages; external-axm contentLocation is the standalone
  // Skill package root.
  const packageRoot = canonicalAxmPackageRoot(occ);
  return {
    key: { scope, type: "skill", name: occ.name },
    origin: isExternal ? { _tag: "external-axm-skill" } : { _tag: "canonical-axm-skill" },
    contentRoot: occ.contentLocation,
    sourcePath: Option.getOrNull(occ.subjectFile),
    packageRoot,
    hasSkillMd: occ.subjectFileExists,
  };
};

const agentDirToObservedSkill = (occ: AgentDirOccurrence, scope: Scope): ObservedSkill => ({
  key: { scope, type: "skill", name: occ.name },
  origin: { _tag: "agent-skill-dir", agentId: occ.agentId },
  contentRoot: occ.contentLocation,
  sourcePath: Option.getOrNull(occ.subjectFile),
  packageRoot: null,
  hasSkillMd: occ.subjectFileExists,
});

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Cached source loaders the factory captures. `Effect.cached` is applied at
 * the loader site (Phase 4); the helper just consumes whatever shape the
 * caller passes in.
 */
interface SkillScopedLoaders {
  readonly settings: Effect.Effect<Option.Option<Settings>, SettingsReadError>;
  readonly lockfile: Effect.Effect<Option.Option<Lockfile>, LockfileReadError>;
}

/**
 * Cached scanner outputs the factory captures. The factory composes
 * canonical-extensions + agent-dir occurrences into the observed skill array.
 */
interface SkillScanners {
  readonly canonical: Effect.Effect<ReadonlyArray<CanonicalExtensionOccurrence>>;
  readonly agentDir: Effect.Effect<ReadonlyArray<AgentDirOccurrence>>;
}

/**
 * Inputs `makeSkillExtensionsApi` captures.
 */
export interface SkillExtensionsApiDeps {
  readonly scope: Scope;
  readonly loaders: SkillScopedLoaders;
  readonly scanners: SkillScanners;
}

/**
 * Public skill API exposed by `ctx.scope(scope).skills`. Cells are
 * dependency-closed and never carry `FileSystem | Path` requirements.
 */
export interface SkillExtensionsApi {
  readonly declared: Effect.Effect<Option.Option<DeclaredSkills>, SettingsReadError>;
  readonly locked: Effect.Effect<Option.Option<LockedSkills>, LockfileReadError>;
  readonly observed: Effect.Effect<ObservedSkills>;
  readonly records: Effect.Effect<
    ReadonlyArray<WorkspaceSkillRecord>,
    SettingsReadError | LockfileReadError
  >;
  readonly byName: (
    name: string,
  ) => Effect.Effect<Option.Option<WorkspaceSkillRecord>, SettingsReadError | LockfileReadError>;
  readonly declaredByName: (
    name: string,
  ) => Effect.Effect<Option.Option<DeclaredSkill>, SettingsReadError>;
  /** Rows for the Pack-supplied members the desired-state graph bound to this subject. */
  readonly packMemberRows: (
    bindings: ReadonlyArray<PackMemberBinding>,
  ) => Effect.Effect<ReadonlyArray<WorkspaceSkillRecord>, SettingsReadError | LockfileReadError>;
  readonly unmanaged: Effect.Effect<
    ReadonlyArray<UnmanagedSkill>,
    SettingsReadError | LockfileReadError
  >;
}

const simpleName = (name: ExtensionName): ExtensionName => name;

const skillPolicy = (
  scope: Scope,
): SubjectPolicy<
  DeclaredSkills,
  LockedSkills,
  ObservedSkills,
  SkillPackMember,
  WorkspaceSkillRecord,
  UnmanagedSkill
> => ({
  declaredEntries: (declared) => declared,
  declaredName: (entry) => entry.name,
  declaredActivation: (entry) => (entry.entry.enabled === false ? "disabled" : "enabled"),
  declaresAcquisition: (entry) => entry.entry.source !== undefined,
  lockedEntries: (locked) => locked,
  lockedName: (entry) => simpleName(entry.name),
  observedEntries: (observed) => observed,
  observedName: (entry) => entry.key.name,
  packMember: ({ name, pack }) => ({ name, providingPack: pack }),
  observationsForRecord: (name, observed) => observed.filter((a) => a.key.name === name),
  notClaimedBySubjectPolicy: () => true,
  buildWorkspaceRecord: (input) => ({
    key: { scope, type: "skill", name: input.name },
    membershipOrigin: input.membershipOrigin,
    activation: input.activation,
    locked: input.locked,
    observed: input.observed,
  }),
  buildUnmanagedRow: (entry) => ({
    key: { scope, type: "skill", name: entry.key.name },
    observed: entry,
  }),
});

/** Records, name lookups and unmanaged rows share one read per scope. */
export const makeSkillExtensionsApi = (
  deps: SkillExtensionsApiDeps,
): Effect.Effect<SkillExtensionsApi> =>
  Effect.gen(function* () {
    const { scope, loaders, scanners } = deps;

    const declared: SkillExtensionsApi["declared"] = loaders.settings.pipe(
      Effect.map((opt) => Option.map(opt, (settings) => declaredFromSettings(settings))),
    );

    const locked: SkillExtensionsApi["locked"] = loaders.lockfile.pipe(
      Effect.map((opt) => Option.map(opt, (lockfile) => lockedFromLockfile(lockfile))),
    );

    const observed: SkillExtensionsApi["observed"] = Effect.gen(function* () {
      const canonical = yield* scanners.canonical;
      const agentDir = yield* scanners.agentDir;
      const fromCanonical = filterMapOccurrences(canonical, "skill", (occ) =>
        canonicalToObservedSkill(occ, scope),
      );
      const fromAgentDir = filterMapOccurrences(agentDir, "skill", (occ) =>
        agentDirToObservedSkill(occ, scope),
      );
      return [...fromCanonical, ...fromAgentDir];
    });

    const policy = skillPolicy(scope);
    const project = yield* Effect.cached(
      buildWorkspaceRecords({
        declared,
        locked,
        observed,
        policy,
      }),
    );

    return {
      ...makeProjectedSubjectCells({
        declared,
        locked,
        observed,
        project,
      }),
      packMemberRows: (bindings) =>
        projectPackMemberRows({ bindings, declared, locked, observed, policy }),
    } satisfies SkillExtensionsApi;
  });
