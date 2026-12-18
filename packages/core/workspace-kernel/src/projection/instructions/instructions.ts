import { randomUUID } from "node:crypto";
import {
  hasWorkspaceObservation,
  makeReadCellTable,
  makeWorkspaceObservation,
  makeWorkspaceValueObservation,
} from "../../operations/index.js";
import { annotateWork, withWork } from "@agentxm/host-primitives/work-observation";
import { NativeEntryRemoval } from "../../locations/index.js";
import type {
  InstructionMechanism,
  InstructionHealth,
  InstructionTargetOwnership,
  ObservedInstructionForm,
  InstructionStatusItem,
} from "./instruction-status.js";
import {
  instructionChangeLocations,
  observeInstructionNativeLocations,
} from "./native-outcomes.js";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Result from "effect/Result";
import { InstructionMaintenanceFailed, type InstructionMaintenanceFailure } from "./errors.js";
import {
  makeScannerFileSystem,
  makeWorkspaceObservationPrerequisite,
  freezeWorkspaceValue,
  ManagedOutputPathSchema,
  type InstructionsConfig,
  type ProjectionDigest,
  type ManagedOutputRowChange,
  type ManagedOutputPath,
  type RecordedManagedOutputRow,
} from "../../workspace-state/index.js";
import {
  ACQUIRED_EXTENSIONS_DIR,
  computeSourceHash,
  digestSelectedWorkspaceText,
  createSymlink,
} from "../../workspace-state/index.js";
import { extensionTypePluralSegments } from "@agentxm/extension-model/unstable/extensions";
import { SETTINGS_FILENAME } from "@agentxm/extension-model/unstable/workspace-files";
import { DISCOVERY_SKIPPED_DIRECTORIES } from "@agentxm/extension-model/unstable/discovery-walk";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import {
  protectWorkspacePath,
  protectCreatedAncestors,
  retireWorkspacePath,
} from "../../settlement/index.js";
import {
  assertNativeMutationWithin,
  assertNativeMutationWithinRoots,
  nativeAuthorityRoots,
  captureContainerIdentity,
  nativeEntryIdentity,
  combineNativeLocationOutcomes,
  verifyContainerIdentity,
  isStructuralInsertion,
  resolveNativeEntry,
  resolveNativeReadLocation,
  type NativeDirectoryInputs,
  type NativeEntryAddress,
  type NativeLocationOutcome,
  isGitManaged,
} from "../../locations/index.js";
import { recordFilePublication } from "../../settlement/index.js";
import { writeFilePreservingIdentity } from "@agentxm/host-primitives";
import { projectionGeneration, projectionIsCurrent, managedOutputDigest } from "../generation.js";
import {
  decideWholeFileWrite,
  recordedOutputComparison,
  type WholeFileLastWrite,
} from "../whole-file-decision.js";
import { decideOutputDeletion, retainedOutputDetail } from "../deletion-guard.js";
import { scopeUnitPath, scopeUnitPathOfEntry } from "../unit-path.js";
import {
  ManagedOutputOverrides,
  REPLACE_UNRECORDED_FLAG,
  type ManagedOutputOverrideFlags,
} from "../managed-output-overrides.js";
import {
  NativeWriteAuthority,
  prepareNativeParentDirectories,
  reconcilePatternList,
  type ManagedRegionState,
} from "../../agent-adapters/index.js";
import { parseFrontmatterEffect } from "@agentxm/extension-content";
import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";
import type {
  AgentDescriptor,
  AgentInstructionsDescriptor,
} from "@agentxm/extension-model/unstable/agents/types";
import type { ConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import { isRelativeWithin } from "@agentxm/host-primitives";

export interface ResolvedInstructionsConfig {
  readonly fileName: string;
  readonly gitignoreAliases: boolean;
}

export interface InstructionsStatus {
  readonly enabled: boolean;
  readonly sourceFileName: string;
  readonly gitignoreAliases: boolean;
  readonly roots: ReadonlyArray<string>;
  /** Canonical source paths the plan expects but the workspace lacks. */
  readonly missingSources: ReadonlyArray<string>;
  /** One row per configured agent at every discovered root. */
  readonly items: ReadonlyArray<InstructionStatusItem>;
  /**
   * AXM-owned targets no current plan item desires — residue of a removed
   * source root, a removed agent, or a changed source filename. Always
   * `health: "stale"` and owned; unowned files outside the plan are not AXM's
   * concern and are never listed.
   */
  readonly staleTargets: ReadonlyArray<InstructionStatusItem>;
}

export interface InstructionsGitignoreStatus {
  readonly file: string;
  readonly present: boolean;
  readonly managed: boolean;
  readonly desired: boolean;
  readonly current: boolean;
  readonly trackedAliases: ReadonlyArray<string>;
  /**
   * How the alias region about to be rewritten compares with AXM's last write.
   * Absent unless a complete region is about to change.
   */
  readonly lastWrite?: "matches" | "modified" | "unrecorded";
}

export interface InstructionProjectionEffect {
  readonly path: string;
  readonly change: "created" | "updated" | "removed";
  /**
   * How the bytes this effect replaces compare with AXM's last write. Absent
   * when nothing is replaced or the target is a link.
   */
  readonly lastWrite?: "matches" | "modified" | "unrecorded";
}

/**
 * One command-scoped observation of the instruction projection: the expected
 * plan plus the filesystem and Git facts read against it at one moment. Status,
 * lint, preflight, cleanup, and sync all consume this value instead of
 * rediscovering roots separately. It is plain data, not a cache or a service.
 */
export interface InstructionProjectionSnapshot {
  readonly nativeRoots?: ReadonlyArray<string>;
  readonly workspaceRoot: string;
  readonly scope: WorkspaceScope;
  readonly eligibleAgentIds: ReadonlyArray<string>;
  readonly eligibleTargets?: ReadonlyArray<string>;
  /**
   * The target paths the prior membership's own observation would plan, when
   * the observation was asked for them and could derive them from its own facts.
   */
  readonly priorRouteTargets?: ReadonlyArray<string>;
  readonly nativeLocations: ReadonlyArray<NativeLocationOutcome>;
  readonly witnesses: ReadonlyArray<{
    readonly path: string;
    readonly anchor: string;
    readonly fingerprint: string;
  }>;
  readonly plan: InstructionProjectionPlan;
  readonly symlinkSupported: boolean;
  readonly status: InstructionsStatus;
  readonly gitignore: InstructionsGitignoreStatus;
  /**
   * The observation's strict `.gitignore` admission and the referent its early
   * read admitted, for a readiness check that directly follows it with no
   * write between, and for a disable's region removal when no alias removal
   * wrote between them. Absent from a hand-built snapshot, which is checked live.
   */
  readonly gitignoreAdmission?: {
    readonly gitManaged: boolean;
    readonly view: "working-tree" | "git-index";
    readonly workspaceRoot: string;
    /** The admitted physical file, or the refusal readiness raises. */
    readonly strict: Result.Result<string, InstructionMaintenanceFailed>;
    readonly earlyReferent: Option.Option<string>;
    readonly regionState: ManagedRegionState["state"];
  };
  /** Recorded `instructions` projection rows the observation decided against. */
  readonly rows: InstructionManagedOutputRows;
  /** Recorded rows no planned or stale copy accounts for; reconciliation withdraws them. */
  readonly orphanRows: ReadonlyArray<ManagedOutputPath>;
  /** Overwrite a differing file at a planned copy path that AXM has no record of writing. */
  readonly replaceUnrecorded: boolean;
  /** Delete recorded copies even when they were modified since AXM last wrote them. */
  readonly discardModified: boolean;
}

/** Recorded `instructions` projection rows, keyed by scope-relative path. */
export type InstructionManagedOutputRows = ReadonlyMap<ManagedOutputPath, RecordedManagedOutputRow>;

/** A projected file a removal kept because AXM cannot show the bytes are its own. */
export interface RetainedInstructionTarget {
  readonly path: string;
  readonly reason: "modified" | "unrecorded";
}

export interface InstructionsSyncResult {
  readonly nativeLocations: ReadonlyArray<NativeLocationOutcome>;
  /**
   * Observed after the writes, never the pre-write snapshot — except for a dry
   * run, which mutates nothing and reports the observation it planned from.
   */
  readonly snapshot: InstructionProjectionSnapshot;
  readonly written: ReadonlyArray<string>;
  readonly removed: ReadonlyArray<string>;
  readonly retained: ReadonlyArray<RetainedInstructionTarget>;
  readonly skipped: ReadonlyArray<string>;
  /** Row edits the caller stages inside its accepted-resolution batch. */
  readonly rowChanges: ReadonlyArray<ManagedOutputRowChange>;
}

const DEFAULT_SOURCE_FILE = "AGENTS.md";
const DEFAULT_GITIGNORE = true;
const INSTRUCTIONS_KIND = "instructions";
const GITIGNORE_UNIT = ManagedOutputPathSchema.make(".gitignore");

/** Apply staged row edits to a row map, for reading back after a write. */
export const withInstructionRowChanges = (
  rows: InstructionManagedOutputRows,
  changes: ReadonlyArray<ManagedOutputRowChange>,
): InstructionManagedOutputRows => {
  const next = new Map(rows);
  for (const change of changes) {
    if (change.kind !== INSTRUCTIONS_KIND) continue;
    if (change.row === undefined) next.delete(change.path);
    else next.set(change.path, { row: change.row, stale: change.row.gen === undefined });
  }
  return next;
};

const recordedRow = (
  rows: InstructionManagedOutputRows,
  unit: Option.Option<ManagedOutputPath>,
): Option.Option<RecordedManagedOutputRow> =>
  Option.flatMap(unit, (key) => Option.fromNullishOr(rows.get(key)));

const withdrawRow = (path: ManagedOutputPath): ManagedOutputRowChange => ({
  kind: INSTRUCTIONS_KIND,
  path,
  row: undefined,
});

/** Generation of one instruction copy: its path, its canonical source, and that source's bytes. */
const copyGeneration = (
  unit: ManagedOutputPath,
  sourceFileName: string,
  sourceContent: string,
  target: string,
): Effect.Effect<ProjectionDigest> =>
  projectionGeneration([unit, sourceFileName, sourceContent], target);

const gitignoreGeneration = (
  patterns: ReadonlyArray<string>,
  file: string,
): Effect.Effect<ProjectionDigest> => projectionGeneration([GITIGNORE_UNIT, ...patterns], file);

/** Apply instruction filename and ignore-policy defaults to the selected settings. */
export const resolveInstructionsConfig = (
  config: InstructionsConfig | undefined,
): ResolvedInstructionsConfig => ({
  fileName: config?.fileName ?? DEFAULT_SOURCE_FILE,
  gitignoreAliases: config?.gitignoreAliases ?? DEFAULT_GITIGNORE,
});

/** Reason an agent is excluded from instruction-file sync. */
type InstructionSkipReason = "no-convention" | "unverified-scope";

/**
 * A single, branch-exhaustive answer to the three questions both the sync
 * engine and the `axm init` plan preview ask about a configured agent:
 * is it syncable, what file/dir does it target, and by what mechanism.
 *
 * `relativeTarget` is relative to an instruction root so this stays free of
 * the FileSystem/Path services and is trivially fixture-testable across the
 * whole registry. The `action` discriminant maps 1:1 to a plan-preview row:
 *
 * - `native`  — agent reads the source file itself (`AGENTS.md`); no write.
 * - `write`   — propagate the source to a distinct native file via symlink or
 *               copy (e.g. `CLAUDE.md`, `GEMINI.md`).
 * - `adapter` — convert the source into a native rules directory.
 * - `skip`    — agent has no encoded instruction-file convention.
 */
export type InstructionTargetResolution =
  | {
      readonly action: "native" | "write" | "adapter";
      readonly mechanism: InstructionMechanism;
      readonly relativeTarget: string;
    }
  | { readonly action: "skip"; readonly reason: InstructionSkipReason };

type InstructionTargetShape =
  | {
      readonly action: "native" | "write" | "adapter";
      readonly relativeTarget: string;
    }
  | { readonly action: "skip"; readonly reason: InstructionSkipReason };

// A standalone file already read by the client needs no alias. Additional
// directories (modular rules) never become managed instruction destinations.
const instructionReader = (
  instructions: AgentInstructionsDescriptor,
  sourceFileName: string,
  scope: WorkspaceScope,
) => {
  const readers = instructions.locations.filter(
    (location) => location.scope === scope && location.applicability.kind === "always",
  );
  return (
    readers.find((location) => location.shape === "file" && location.path === sourceFileName) ??
    readers.find((location) => location.role === "primary")
  );
};

const resolveInstructionTargetShape = (args: {
  readonly instructions: AgentInstructionsDescriptor | undefined;
  readonly sourceFileName: string;
  readonly scope?: WorkspaceScope;
}): InstructionTargetShape => {
  const { instructions, sourceFileName } = args;
  if (instructions === undefined || !instructions.writerSupported)
    return { action: "skip", reason: "no-convention" };
  const scope = args.scope ?? "project";
  const primary = instructionReader(instructions, sourceFileName, scope);
  if (primary === undefined)
    return {
      action: "skip",
      reason: instructions.scopes.includes(scope) ? "unverified-scope" : "no-convention",
    };
  if (primary.shape === "directory") return { action: "adapter", relativeTarget: primary.path };
  return {
    action: primary.path === sourceFileName ? "native" : "write",
    relativeTarget: primary.path,
  };
};

/**
 * Select the primary instruction target and write mechanism or return a skip reason for
 * unsupported conventions.
 */
export const resolveInstructionTarget = (args: {
  readonly instructions: AgentInstructionsDescriptor | undefined;
  readonly sourceFileName: string;
  readonly symlinkSupported: boolean;
  readonly scope?: WorkspaceScope;
}): InstructionTargetResolution => {
  const { instructions, sourceFileName, symlinkSupported } = args;
  const shape = resolveInstructionTargetShape({
    instructions,
    sourceFileName,
    ...(args.scope === undefined ? {} : { scope: args.scope }),
  });
  if (shape.action === "skip") return shape;
  if (shape.action === "native") return { ...shape, mechanism: "native" };
  if (shape.action === "adapter") return { ...shape, mechanism: "adapter" };
  return { ...shape, mechanism: symlinkSupported ? "symlink" : "copy" };
};

const toInstructionHealth = (args: {
  readonly sourceExists: boolean;
  readonly mechanism: InstructionMechanism;
  readonly ownership: InstructionTargetOwnership;
  readonly observedForm: ObservedInstructionForm;
}): InstructionHealth => {
  if (!args.sourceExists) return "missing-source";
  if (args.mechanism === "adapter" || args.mechanism === "none") return "unsupported";
  if (args.observedForm === "broken-link") return "broken-link";
  if (args.observedForm === "none") return "missing-target";
  if (args.ownership === "owned-drift" || args.ownership === "unowned") return "drift";
  return "ok";
};

// -----------------------------------------------------------------------------
// Discovery — one tree walk yields the instruction roots and every path where
// a registry-known alias convention is present, configured or not. The walk
// lists each directory it enters once and takes entry types from that listing,
// so its filesystem cost follows the number of directories, not entries.
// -----------------------------------------------------------------------------

type DirectoryListing = ReadonlyArray<FileSystem.DirectoryEntry>;

const EMPTY_LISTING: DirectoryListing = [];

const listingHas = (listing: DirectoryListing, name: string): boolean =>
  listing.some((entry) => entry.name === name);

/**
 * A nested directory carrying its own `.git` entry is a separate working tree —
 * a registered worktree (`.git` file), a submodule, or a nested clone — and one
 * carrying its own `axm.json` is a separate AXM workspace. Their
 * instruction files belong to that tree, so propagation and cleanup stop at
 * the boundary rather than attributing the foreign tree's state to this
 * workspace or removing aliases it legitimately owns. The directory's own
 * listing decides, by exact name.
 *
 * The workspace root is visited directly and never tested, so a workspace that
 * is itself a repository still propagates normally.
 */
const marksSeparateTree = (listing: DirectoryListing): boolean =>
  listingHas(listing, ".git") || listingHas(listing, SETTINGS_FILENAME);

interface OwnFileConvention {
  readonly declaration: AgentInstructionsDescriptor["locations"][number];
  readonly scope: WorkspaceScope;
  readonly agentId: ConfigurableAgentId;
  readonly agentName: string;
  readonly relativeTarget: string;
}

/**
 * Every own-file alias convention the compiled agent registry knows. Sweeping
 * these, rather than only the configured agents, is what lets cleanup find an
 * alias whose agent was removed from configuration without remembering
 * anything. A convention the registry no longer carries is not covered.
 */
const OWN_FILE_CONVENTIONS: ReadonlyArray<OwnFileConvention> = Object.values(
  AGENT_DESCRIPTORS,
).flatMap((descriptor) =>
  (descriptor.instructions?.locations ?? [])
    .filter((location) => location.shape === "file" && location.applicability.kind === "always")
    .map((location) => ({
      agentId: descriptor.id,
      agentName: descriptor.name,
      relativeTarget: location.path,
      scope: location.scope,
      declaration: location,
    })),
);

/**
 * Leading directories of nested own-file conventions, such as `.junie`. They
 * are agent configuration, not project trees: an alias AXM writes there must
 * never be rediscovered as a canonical source of its own root. Their listings
 * are still swept for residue, so aliases an earlier discovery wrote inside
 * them remain removable.
 */
const AGENT_CONVENTION_DIRS: ReadonlySet<string> = new Set(
  OWN_FILE_CONVENTIONS.filter((convention) => convention.scope === "project").flatMap(
    (convention) => {
      const [head, ...rest] = convention.relativeTarget.split("/");
      return head !== undefined && rest.length > 0 ? [head] : [];
    },
  ),
);

// The acquired-extension root and each extension kind's authored root.
const PROJECT_EXTENSION_ROOTS: ReadonlySet<string> = new Set<string>([
  ACQUIRED_EXTENSIONS_DIR,
  ...extensionTypePluralSegments,
]);

const shouldSkipDir = (name: string, scope: WorkspaceScope): boolean =>
  DISCOVERY_SKIPPED_DIRECTORIES.has(name) ||
  (scope === "project" && PROJECT_EXTENSION_ROOTS.has(name)) ||
  AGENT_CONVENTION_DIRS.has(name);

interface InstructionTargetCandidate extends Omit<OwnFileConvention, "declaration"> {
  readonly root: string;
  readonly targetPath: string;
}

interface InstructionTree {
  readonly roots: ReadonlyArray<string>;
  readonly candidates: ReadonlyArray<InstructionTargetCandidate>;
}

const EMPTY_TREE: InstructionTree = { roots: [], candidates: [] };

/**
 * Whether `relativeTarget` names an entry below `dir`, including a broken
 * symlink. Directory listings decide presence rather than `exists`, so a
 * case-insensitive filesystem cannot present an authored `claude.md` as the
 * `CLAUDE.md` convention. An intermediate directory is admitted before it is
 * listed through `list`.
 */
const hasEntryAt = (args: {
  readonly dir: string;
  readonly listing: DirectoryListing;
  readonly relativeTarget: string;
  readonly list: (
    dir: string,
  ) => Effect.Effect<DirectoryListing, never, FileSystem.FileSystem | Path.Path>;
}) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const segments = args.relativeTarget.split(path.sep === "\\" ? /[\\/]/ : "/");
    let current = args.dir;
    let listing = args.listing;
    for (const [index, segment] of segments.entries()) {
      if (!listingHas(listing, segment)) return false;
      if (index === segments.length - 1) return true;
      current = path.join(current, segment);
      const safe = yield* assertNativeMutationWithin(args.dir, current, "content").pipe(
        Effect.option,
      );
      if (Option.isNone(safe)) return false;
      listing = yield* args.list(current);
    }
    return true;
  });

const instructionTreeRoutes = (
  path: Path.Path,
  workspaceRoot: string,
  scope: WorkspaceScope,
  nativeDirectoryInputs?: NativeDirectoryInputs,
) => {
  const conventions = OWN_FILE_CONVENTIONS.flatMap(({ declaration, ...convention }) => {
    // An additional reader is never the destination of a generated alias.
    // Several clients can read the very same file owned by one writer.
    if (declaration.role !== "primary") return [];
    const resolved = resolveNativeReadLocation(
      path,
      convention.agentId,
      declaration,
      { workspaceRoot, scope },
      nativeDirectoryInputs ?? { skillsDirectoryOverrides: {} },
    );
    return resolved === undefined
      ? []
      : [
          {
            ...convention,
            targetPath: resolved.path,
            relativeTarget: path.relative(workspaceRoot, resolved.path),
          },
        ];
  });
  const allowedRoots = nativeAuthorityRoots(
    path,
    { workspaceRoot, scope },
    nativeDirectoryInputs ?? { skillsDirectoryOverrides: {} },
  );
  return { conventions, allowedRoots };
};

const walkInstructionTree = (
  workspaceRoot: string,
  fileName: string,
  scope: WorkspaceScope,
  { conventions: declaredConventions, allowedRoots }: ReturnType<typeof instructionTreeRoutes>,
): Effect.Effect<InstructionTree, never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const fs = yield* makeScannerFileSystem(yield* FileSystem.FileSystem);
    const path = yield* Path.Path;
    const listed = yield* Ref.make(0);
    // A listing failure (missing, denied, not a directory, vanished mid-walk)
    // reads as an empty directory: discovery never fails.
    const list = (dir: string) =>
      Ref.update(listed, (count) => count + 1).pipe(
        Effect.andThen(fs.readDirectoryEntries(dir)),
        Effect.catch(() => Effect.succeed(EMPTY_LISTING)),
      );
    /**
     * Directory symlinks are not entered: the linked tree is reachable under
     * its own path, and following the link would make the same files appear
     * as two roots and could carry the sweep outside the workspace. An entry
     * the listing types as a directory or as any other non-link type is
     * decided by the listing alone. An entry it types as a link, or cannot
     * type, costs one `lstat` and is entered only when that reports a
     * directory: a listing can report a directory that is not a link as a
     * link, as Windows listings do for reparse points.
     */
    const isDirectoryEntry = (dir: string, entry: FileSystem.DirectoryEntry) =>
      entry.type === "SymbolicLink" || entry.type === "Unknown"
        ? fs.lstat(path.join(dir, entry.name)).pipe(
            Effect.map((info) => info.type === "Directory"),
            Effect.catch(() => Effect.succeed(false)),
          )
        : Effect.succeed(entry.type === "Directory");
    const conventions = declaredConventions.filter(
      (convention) =>
        convention.relativeTarget !== fileName && isRelativeWithin(path, convention.relativeTarget),
    );
    /**
     * Listings of the convention directories one directory's candidates read
     * through, such as `.junie`. The walk reuses a remembered listing when it
     * reaches the same convention directory as a child, so it is listed once.
     */
    const remembering = (remembered: Map<string, DirectoryListing>) => (dir: string) => {
      const known = remembered.get(dir);
      return known === undefined
        ? list(dir).pipe(Effect.tap((listing) => Effect.sync(() => remembered.set(dir, listing))))
        : Effect.succeed(known);
    };
    const candidatesIn = (
      dir: string,
      listing: DirectoryListing,
      remembered: Map<string, DirectoryListing>,
    ) =>
      Effect.forEach(
        // The canonical filename is a source wherever it appears, never an alias.
        conventions,
        (convention) =>
          hasEntryAt({
            dir,
            listing,
            relativeTarget: convention.relativeTarget,
            list: remembering(remembered),
          }).pipe(
            Effect.map((present): ReadonlyArray<InstructionTargetCandidate> =>
              present
                ? [
                    {
                      ...convention,
                      root: dir,
                      targetPath: path.join(dir, convention.relativeTarget),
                    },
                  ]
                : [],
            ),
          ),
        { concurrency: 1 },
      ).pipe(Effect.map((found) => found.flat()));
    const visit = (
      dir: string,
      nested: boolean,
    ): Effect.Effect<InstructionTree, never, FileSystem.FileSystem | Path.Path> =>
      Effect.gen(function* () {
        const listing = yield* list(dir);
        if (nested && marksSeparateTree(listing)) return EMPTY_TREE;
        const remembered = new Map<string, DirectoryListing>();
        const hasSource = yield* hasEntryAt({
          dir,
          listing,
          relativeTarget: fileName,
          list: remembering(remembered),
        });
        const candidates = yield* candidatesIn(dir, listing, remembered);
        // A user workspace is the home directory for storage purposes, not a
        // project tree. Recursing from it can enter cloud-backed mounts and
        // hydrate files that have nothing to do with agent configuration.
        const children =
          scope === "user"
            ? []
            : yield* Effect.forEach(
                listing.filter(
                  (entry) =>
                    !shouldSkipDir(entry.name, scope) || AGENT_CONVENTION_DIRS.has(entry.name),
                ),
                (entry) =>
                  Effect.gen(function* () {
                    if (!(yield* isDirectoryEntry(dir, entry))) return EMPTY_TREE;
                    const full = path.join(dir, entry.name);
                    if (AGENT_CONVENTION_DIRS.has(entry.name)) {
                      return {
                        roots: [],
                        candidates: yield* candidatesIn(
                          full,
                          yield* remembering(remembered)(full),
                          new Map(),
                        ),
                      };
                    }
                    return yield* visit(full, true);
                  }),
                { concurrency: 16 },
              );
        return {
          roots: [...(hasSource ? [dir] : []), ...children.flatMap((child) => child.roots)],
          candidates: [...candidates, ...children.flatMap((child) => child.candidates)],
        };
      });
    const tree = yield* visit(workspaceRoot, false).pipe(
      Effect.provideService(FileSystem.FileSystem, fs),
    );
    const externalCandidates =
      scope === "project"
        ? []
        : (yield* Effect.forEach(
            declaredConventions.filter((convention) =>
              convention.relativeTarget.startsWith(`..${path.sep}`),
            ),
            (convention) =>
              assertNativeMutationWithinRoots(
                allowedRoots,
                convention.targetPath,
                "entry",
                workspaceRoot,
              ).pipe(
                Effect.map(({ address }): ReadonlyArray<InstructionTargetCandidate> =>
                  address.kind === "absent" ? [] : [{ ...convention, root: workspaceRoot }],
                ),
                Effect.catch(() => Effect.succeed<ReadonlyArray<InstructionTargetCandidate>>([])),
              ),
          )).flat();
    // One count per walk: annotation replaces counters rather than adding them.
    yield* annotateWork({ "axm.work.count": yield* Ref.get(listed) });
    return {
      roots: tree.roots,
      candidates: [...tree.candidates, ...externalCandidates],
    };
  });

const instructionTrees = makeWorkspaceObservation<InstructionTree, never>();

/** The tree depends on routing inputs and scope, independently of the projection's readers or rows. */
const discoverInstructionTree = (
  workspaceRoot: string,
  fileName: string,
  scope: WorkspaceScope,
  inputs?: NativeDirectoryInputs,
): ReturnType<typeof walkInstructionTree> => {
  return Effect.gen(function* () {
    const routes = instructionTreeRoutes(yield* Path.Path, workspaceRoot, scope, inputs);
    const key = JSON.stringify([
      workspaceRoot,
      fileName,
      scope,
      routes.conventions.map(({ agentId, relativeTarget }) => [agentId, relativeTarget]),
      [...routes.allowedRoots].sort(),
    ]);
    return yield* instructionTrees(
      key,
      withWork(
        walkInstructionTree(workspaceRoot, fileName, scope, routes).pipe(
          Effect.map(freezeWorkspaceValue),
        ),
        "axm.observation.instruction-tree",
      ),
    );
  });
};

/**
 * Probe symlink support at the workspace root, returning false when the filesystem refuses the
 * probe.
 */
export const probeSymlinkSupport = (workspaceRoot: string) =>
  Effect.scoped(
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* assertNativeMutationWithin(workspaceRoot, workspaceRoot, "content");
      if (root.referentPath === undefined) return false;
      // Exclusive sibling names exercise a real file link on the selected filesystem.
      const nonce = yield* Effect.sync(randomUUID);
      const stem = `.axm-instructions-symlink-probe-${nonce}`;
      const spelling = `${stem}.target`;
      const target = path.join(root.referentPath, spelling);
      const link = path.join(root.referentPath, `${stem}.link`);
      yield* Effect.acquireRelease(
        Effect.gen(function* () {
          yield* fs.writeFileString(target, nonce, { flag: "wx", mode: 0o600 });
          return yield* captureContainerIdentity({ nativeRoot: workspaceRoot, target });
        }),
        (identity) =>
          Effect.gen(function* () {
            if (
              (yield* verifyContainerIdentity(identity, { nativeRoot: workspaceRoot, target })) &&
              (yield* fs.readFileString(target)) === nonce
            )
              yield* fs.remove(target);
          }).pipe(Effect.ignore),
      );
      const linkIdentity = fs.lstat(link).pipe(Effect.map(nativeEntryIdentity));
      yield* Effect.acquireRelease(
        fs.symlink(spelling, link).pipe(Effect.andThen(linkIdentity)),
        (created) =>
          Effect.gen(function* () {
            if (Option.isSome(created) && !Option.contains(yield* linkIdentity, created.value))
              return;
            if ((yield* fs.readLink(link)) === spelling) yield* fs.remove(link);
          }).pipe(Effect.ignore),
      );
      return (yield* fs.readFileString(link)) === nonce;
    }),
  ).pipe(Effect.catch(() => Effect.succeed(false)));

const withSymlinkCapability = makeWorkspaceObservationPrerequisite<boolean, never>();
/** Read the chosen instruction source and its projection after the temporary native probe has retired. */
export const withInstructionProjectionCapability = <A, E, R>(
  workspaceRoot: string,
  read: (supported: boolean) => Effect.Effect<A, E, R>,
) => withSymlinkCapability(workspaceRoot, probeSymlinkSupport(workspaceRoot), read);

/**
 * Human-readable status line. Agents whose native convention AXM cannot write —
 * a rules directory it converts nothing into, or a secondary rules directory
 * beside the instruction file — say so explicitly, so "ok" is never claimed for
 * a location AXM never touched. An unowned collision names itself so the next
 * action is never guessed from a generic "needs attention".
 */
const instructionDetails = (
  descriptor: AgentInstructionsDescriptor,
  health: InstructionHealth,
  ownership: InstructionTargetOwnership,
): string => {
  if (descriptor.kind === "rules-dir") {
    return "The declared native rules directory is not yet synced by AXM.";
  }
  const base =
    health === "ok"
      ? "Instruction file is current."
      : ownership === "unowned"
        ? "An unowned file occupies the instruction target; AXM will not modify it."
        : "Instruction file needs attention.";
  const secondary = descriptor.locations
    .filter((location) => location.role === "additional" && location.shape === "directory")
    .map((location) => location.path);
  return secondary.length === 0
    ? base
    : `${base} Native rules directories ${secondary.join(", ")} are not synced by AXM.`;
};

const STALE_TARGET_DETAILS =
  "The current settings no longer require this AXM-managed instruction file. Sync will remove it.";

/**
 * Admitted referent bytes shared by the reads of one observation or one
 * prepare call. Every read still admits its own path with its own roots
 * first; only the bytes of the referent that admission selected are shared.
 */
class InstructionReadCells extends Context.Service<
  InstructionReadCells,
  {
    readonly read: (
      referentPath: string,
      fresh: Effect.Effect<Option.Option<string>>,
    ) => Effect.Effect<Option.Option<string>>;
  }
>()("@agentxm/workspace-kernel/projection/instructions/instructions/InstructionReadCells") {}

/** The physical writer and standalone callers negotiate their operands before publication.
 * Ordinary stable readers already share this referent through the execution's filesystem.
 */
const withInstructionReadCells = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    if (yield* hasWorkspaceObservation) return yield* effect;
    const cells = makeReadCellTable<Option.Option<string>, never>();
    return yield* effect.pipe(
      Effect.provideService(InstructionReadCells, { read: cells.read }),
      Effect.ensuring(Effect.sync(cells.close)),
    );
  });

/**
 * Content admissions shared by the planned-item and missing-source reads of
 * one observation, which run with no write between them. A key names the
 * resolved roots, the resolved path and the owner root, so an admission under
 * other roots is never reused. Witnesses, prepare and every read outside those
 * two stages admit their paths fresh. The planned items also share the entry
 * resolutions that classify their links, under keys of their own.
 */
type InstructionAdmission = Effect.Effect<
  Option.Option<NativeEntryAddress>,
  never,
  FileSystem.FileSystem | Path.Path
>;

class InstructionAdmissionCells extends Context.Service<
  InstructionAdmissionCells,
  {
    readonly admit: (key: string, fresh: InstructionAdmission) => InstructionAdmission;
  }
>()("@agentxm/workspace-kernel/projection/instructions/instructions/InstructionAdmissionCells") {}

/**
 * Run `use` with a `share` that lets the effects it wraps reuse one another's
 * content admissions, until `use` ends. Only a completed admission is kept;
 * a defect or an interruption is never reused.
 */
const withInstructionAdmissionCells = <A, E, R>(
  use: (
    share: <B, E2, R2>(effect: Effect.Effect<B, E2, R2>) => Effect.Effect<B, E2, R2>,
  ) => Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> =>
  Effect.suspend(() => {
    const cells = makeReadCellTable<Option.Option<NativeEntryAddress>, never>("successes");
    const share = <B, E2, R2>(effect: Effect.Effect<B, E2, R2>) =>
      Effect.provideService(effect, InstructionAdmissionCells, { admit: cells.read });
    return use(share).pipe(Effect.ensuring(Effect.sync(cells.close)));
  });

/** One call's own content admission of a path and, for a readable entry, its referent's bytes. */
interface AdmittedInstructionRead {
  readonly referentPath: string;
  /** The entry kind the admission resolved. */
  readonly kind: NativeEntryAddress["kind"];
  /** Only regular files and links to regular files can be read. */
  readonly readable: boolean;
  readonly content: Option.Option<string>;
}

const readAdmittedFile = (
  filePath: string,
  workspaceRoot: string,
  nativeRoots: ReadonlyArray<string> = [workspaceRoot],
): Effect.Effect<
  Option.Option<AdmittedInstructionRead>,
  never,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const admit = assertNativeMutationWithinRoots(
      nativeRoots,
      filePath,
      "content",
      workspaceRoot,
    ).pipe(
      Effect.map((selected) => selected.address),
      Effect.option,
    );
    const admissions = yield* Effect.serviceOption(InstructionAdmissionCells);
    const address = Option.isSome(admissions)
      ? yield* admissions.value.admit(
          JSON.stringify([
            nativeRoots.map((root) => path.resolve(root)),
            path.resolve(filePath),
            "content",
            path.resolve(workspaceRoot),
          ]),
          admit,
        )
      : yield* admit;
    if (Option.isNone(address) || address.value.referentPath === undefined)
      return Option.none<AdmittedInstructionRead>();
    const referentPath = address.value.referentPath;
    const kind = address.value.kind;
    const regular =
      kind === "file" ||
      (kind === "symlink" &&
        (yield* fs.stat(referentPath).pipe(
          Effect.map((info) => info.type === "File"),
          Effect.catch(() => Effect.succeed(false)),
        )));
    if (!regular)
      return Option.some({ referentPath, kind, readable: false, content: Option.none<string>() });
    const fresh = fs.readFileString(referentPath).pipe(Effect.option);
    const cells = yield* Effect.serviceOption(InstructionReadCells);
    const content = Option.isSome(cells)
      ? yield* cells.value.read(referentPath, fresh)
      : yield* fresh;
    return Option.some({ referentPath, kind, readable: true, content });
  });

const readFileOption = (
  filePath: string,
  workspaceRoot: string,
  nativeRoots: ReadonlyArray<string> = [workspaceRoot],
) =>
  Effect.map(
    readAdmittedFile(filePath, workspaceRoot, nativeRoots),
    Option.flatMap((read) => read.content),
  );

const byteLength = (text: string) => new TextEncoder().encode(text).byteLength;

/**
 * Assess the whole source after composition, not just the region AXM owns.
 * Only resolve local includes through the same physical admission as the
 * source. Never expose an included file's text in diagnostics or plan data.
 */
export const instructionSizeWarning = Effect.fnUntraced(function* (args: {
  readonly workspaceRoot: string;
  readonly source: string;
  readonly content: string;
  readonly agentIds: ReadonlyArray<string>;
}) {
  const readers = args.agentIds.flatMap((id) => {
    const agent = findAgentDescriptor(id);
    const limit = agent?.instructions?.maxFileBytes;
    return agent === undefined || limit === undefined ? [] : [{ agent, limit }];
  });
  if (readers.length === 0) return undefined;
  const path = yield* Path.Path;
  const file = path.relative(args.workspaceRoot, args.source);
  const warnings = new Set<string>();
  const rawBytes = byteLength(args.content);
  let bytes = rawBytes;
  let unresolved = false;
  if (readers.some(({ agent }) => agent.instructions?.importSyntax === "at-link")) {
    for (const match of args.content.matchAll(/@\[[^\]\n]*\]\(([^)\n]+)\)/gu)) {
      const target = match[1];
      if (target === undefined) continue;
      const included = target.startsWith("~/")
        ? Option.none<string>()
        : yield* readFileOption(
            path.resolve(path.dirname(args.source), target),
            args.workspaceRoot,
          );
      if (Option.isNone(included)) {
        unresolved = true;
        continue;
      }
      const body = yield* parseFrontmatterEffect(included.value).pipe(
        Effect.map((parsed) => parsed.body),
        Effect.option,
      );
      if (Option.isNone(body) || /@\[[^\]\n]*\]\([^)\n]+\)/u.test(body.value)) {
        unresolved = true;
        continue;
      }
      bytes += byteLength(body.value) - byteLength(match[0]);
    }
  }
  for (const { agent, limit } of readers) {
    const expands = agent.instructions?.importSyntax === "at-link";
    const size = expands ? bytes : rawBytes;
    if (unresolved && expands) {
      warnings.add(
        `Cannot verify ${agent.name}'s ${limit}-byte limit for ${file}. Check nested, missing or unreadable includes and paths outside this workspace.`,
      );
    } else if (size > limit) {
      warnings.add(
        `${file} is ${size} UTF-8 bytes. ${agent.name} truncates instructions after ${limit} bytes. Shorten the file or move supporting detail to a separate document.`,
      );
    }
  }
  return warnings.size === 0 ? undefined : [...warnings].join(" ");
});

// Physical admission always precedes these pure calculations. A selected source
// owns one previous explicit value for each digest for this workspace execution.
const witnessAddressDigest = makeWorkspaceValueObservation<string>("selected-live-input");
const witnessContentDigest = makeWorkspaceValueObservation<string>("selected-live-input");

/**
 * Ephemeral observation proof; only digests and filesystem identity cross
 * planning. The admitted read the content digest was taken from is returned
 * beside it, for a caller that publishes exactly the bytes it just verified.
 */
const observeInstructionWitness = (
  workspaceRoot: string,
  target: string,
  observedAnchor?: string,
  nativeRoots: ReadonlyArray<string> = [workspaceRoot],
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const { address, nativeRoot } = yield* assertNativeMutationWithinRoots(
      nativeRoots,
      target,
      "entry",
      workspaceRoot,
    );
    let anchor = observedAnchor ?? path.dirname(address.entryPath);
    while (observedAnchor === undefined && !(yield* fs.exists(anchor))) {
      const parent = path.dirname(anchor);
      if (parent === anchor)
        return {
          anchor,
          fingerprint: "unreadable",
          read: Option.none<AdmittedInstructionRead>(),
        };
      anchor = parent;
    }
    const parentIdentity = yield* captureContainerIdentity({
      nativeRoot: anchor,
      ownerRoot: workspaceRoot,
      target: anchor,
    });
    const identity =
      address.kind === "absent"
        ? Option.none()
        : yield* captureContainerIdentity({ nativeRoot, ownerRoot: workspaceRoot, target }).pipe(
            Effect.option,
          );
    const read =
      address.kind === "directory" || address.kind === "absent"
        ? Option.none<AdmittedInstructionRead>()
        : yield* readAdmittedFile(target, workspaceRoot, nativeRoots);
    const content = Option.flatMap(read, (admitted) => admitted.content);
    let contentDigest = Option.none<string>();
    if (Option.isSome(content) && Option.isSome(read)) {
      const compute = digestSelectedWorkspaceText(
        fs,
        read.value.referentPath,
        content.value,
        computeSourceHash(content.value, "axm.hash.instruction-witness"),
      );
      contentDigest = Option.some(
        yield* witnessContentDigest(content.value, compute, read.value.referentPath),
      );
    }
    const input = JSON.stringify({ address, parentIdentity, identity, content: contentDigest });
    const calculate = computeSourceHash(input, "axm.hash.instruction-witness");
    const fingerprint = yield* witnessAddressDigest(input, calculate, target);
    return { anchor, fingerprint, read };
  }).pipe(
    Effect.catch(() =>
      Effect.succeed({
        anchor: observedAnchor ?? workspaceRoot,
        fingerprint: "unreadable",
        read: Option.none<AdmittedInstructionRead>(),
      }),
    ),
  );

const instructionWitness = (
  workspaceRoot: string,
  target: string,
  observedAnchor?: string,
  nativeRoots: ReadonlyArray<string> = [workspaceRoot],
) =>
  Effect.map(
    observeInstructionWitness(workspaceRoot, target, observedAnchor, nativeRoots),
    ({ anchor, fingerprint }) => ({ anchor, fingerprint }),
  );

/**
 * Re-take every selected witness fresh and refuse any that changed. Returns
 * the admitted reads of the passing witnesses named in `sourcePaths`.
 */
const verifyInstructionWitnesses = (
  snapshot: InstructionProjectionSnapshot,
  selected: ReadonlySet<string> | undefined,
  sourcePaths: ReadonlyArray<string>,
) =>
  Effect.gen(function* () {
    const sourceReads: Array<AdmittedInstructionRead> = [];
    for (const witness of snapshot.witnesses) {
      if (selected !== undefined && !selected.has(witness.path)) continue;
      const current =
        witness.fingerprint === "unreadable"
          ? undefined
          : yield* observeInstructionWitness(
              snapshot.workspaceRoot,
              witness.path,
              witness.anchor,
              snapshot.nativeRoots,
            );
      if (current === undefined || current.fingerprint !== witness.fingerprint) {
        return yield* new InstructionMaintenanceFailed({
          category: "conflict",
          detail: `Instruction input changed after observation: ${witness.path}`,
        });
      }
      if (sourcePaths.includes(witness.path)) sourceReads.push(...Option.toArray(current.read));
    }
    return sourceReads;
  });

const assertInstructionWitnesses = (
  snapshot: InstructionProjectionSnapshot,
  selected?: ReadonlySet<string>,
) => Effect.asVoid(verifyInstructionWitnesses(snapshot, selected, []));

/** The physical file a strict `.gitignore` admission selects. */
const ignoreFilePath = (address: NativeEntryAddress): string =>
  address.referentPath ?? address.entryPath;

const instructionContentAddress = (workspaceRoot: string, target: string) =>
  assertNativeMutationWithin(workspaceRoot, target, "content").pipe(
    Effect.mapError(
      (cause) =>
        new InstructionMaintenanceFailed({
          category: "conflict",
          detail: `Instruction content leaves the selected workspace authority: ${target}`,
          cause,
        }),
    ),
  );

const isSamePath = (path: Path.Path, left: string, right: string): boolean =>
  path.resolve(left) === path.resolve(right);

const findAgentDescriptor = (agentId: string): AgentDescriptor | undefined =>
  Object.values(AGENT_DESCRIPTORS).find((descriptor) => descriptor.id === agentId);

type PlannedInstructionItem =
  | {
      readonly action: "skip";
      readonly reason: "unknown-agent";
      readonly root: string;
      readonly agentId: string;
      readonly agentName: string;
      readonly sourcePath: string;
    }
  | {
      readonly action: "skip";
      readonly reason: InstructionSkipReason;
      readonly root: string;
      readonly agentId: ConfigurableAgentId;
      readonly agentName: string;
      readonly sourcePath: string;
    }
  | {
      readonly action: "native" | "write" | "adapter";
      readonly root: string;
      readonly agentId: ConfigurableAgentId;
      readonly agentName: string;
      readonly sourcePath: string;
      readonly targetPath: string;
      readonly relativeTarget: string;
      readonly instructions: AgentInstructionsDescriptor;
    };

interface InstructionProjectionPlan {
  readonly roots: ReadonlyArray<string>;
  readonly items: ReadonlyArray<PlannedInstructionItem>;
}

const buildInstructionProjectionPlan = (args: {
  readonly roots: ReadonlyArray<string>;
  readonly scope?: WorkspaceScope;
  readonly nativeDirectoryInputs?: NativeDirectoryInputs;
  readonly configuredAgents: ReadonlyArray<string>;
  readonly sourceFileName: string;
  readonly path: Path.Path;
}): InstructionProjectionPlan => ({
  roots: args.roots,
  items: args.roots.flatMap((root) => {
    const sourcePath = args.path.join(root, args.sourceFileName);
    return args.configuredAgents.map((agentId): PlannedInstructionItem => {
      const descriptor = findAgentDescriptor(agentId);
      if (descriptor === undefined) {
        return {
          action: "skip",
          reason: "unknown-agent",
          root,
          agentId,
          agentName: agentId,
          sourcePath,
        };
      }
      const instructions = descriptor.instructions;
      if (instructions === undefined) {
        return {
          action: "skip",
          reason: "no-convention",
          root,
          agentId: descriptor.id,
          agentName: descriptor.name,
          sourcePath,
        };
      }
      const shape = resolveInstructionTargetShape({
        instructions,
        sourceFileName: args.sourceFileName,
        scope: args.scope ?? "project",
      });
      if (shape.action === "skip") {
        return { ...shape, root, agentId: descriptor.id, agentName: descriptor.name, sourcePath };
      }
      const declaration = instructionReader(
        instructions,
        args.sourceFileName,
        args.scope ?? "project",
      );
      const resolved =
        declaration === undefined
          ? undefined
          : resolveNativeReadLocation(
              args.path,
              descriptor.id,
              declaration,
              { workspaceRoot: root, scope: args.scope ?? "project" },
              args.nativeDirectoryInputs ?? { skillsDirectoryOverrides: {} },
            );
      if (resolved === undefined)
        return {
          action: "skip",
          reason: "unverified-scope",
          root,
          agentId: descriptor.id,
          agentName: descriptor.name,
          sourcePath,
        };
      return {
        ...shape,
        root,
        agentId: descriptor.id,
        agentName: descriptor.name,
        sourcePath,
        targetPath: resolved.path,
        instructions,
      };
    });
  }),
});

// -----------------------------------------------------------------------------
// Observation — ownership is inspected, never remembered.
// -----------------------------------------------------------------------------

const fileExists = (filePath: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    return yield* fs.exists(filePath).pipe(Effect.catch(() => Effect.succeed(false)));
  });

const resolveLinkTarget = (path: Path.Path, linkPath: string, linkTarget: string): string =>
  path.resolve(path.dirname(linkPath), linkTarget);

/**
 * The entry that classifies a link's referent or source. Inside a stage that
 * shares admissions it is resolved once per path for that stage; elsewhere it
 * is resolved live.
 */
const linkClassificationEntry = (target: string): InstructionAdmission =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const fresh = resolveNativeEntry(target).pipe(Effect.option);
    const admissions = yield* Effect.serviceOption(InstructionAdmissionCells);
    return Option.isSome(admissions)
      ? yield* admissions.value.admit(
          JSON.stringify(["link-classification", path.resolve(target)]),
          fresh,
        )
      : yield* fresh;
  });

/**
 * An observed path's row key. Observation is total: a path that leaves, or
 * cannot be located beneath, the scope root has no key and so no recorded row.
 */
const observedUnitPath = (
  workspaceRoot: string,
  targetPath: string,
): Effect.Effect<Option.Option<ManagedOutputPath>, never, FileSystem.FileSystem | Path.Path> =>
  scopeUnitPath(workspaceRoot, targetPath).pipe(Effect.catch(() => Effect.succeedNone));

interface ObservedTargetPath {
  readonly ownership: InstructionTargetOwnership;
  readonly observedForm: ObservedInstructionForm;
  readonly lastWrite?: WholeFileLastWrite;
}

const observed = (
  ownership: InstructionTargetOwnership,
  observedForm: ObservedInstructionForm,
): ObservedTargetPath => ({ ownership, observedForm });

interface TargetPathObservationArgs {
  readonly nativeRoots?: ReadonlyArray<string>;
  readonly workspaceRoot: string;
  readonly sourcePath: string;
  readonly targetPath: string;
  readonly sourceContent: Effect.Effect<
    Option.Option<string>,
    never,
    FileSystem.FileSystem | Path.Path
  >;
  readonly sourceFileName: string;
  readonly rows: InstructionManagedOutputRows;
}

/** A target's classification and the row key classification computed for it. */
interface KeyedTargetObservation {
  readonly target: ObservedTargetPath;
  /** Undefined when classification never keyed the path; `None` when the path has no key. */
  readonly rowKey: Option.Option<ManagedOutputPath> | undefined;
}

const unkeyed = (target: ObservedTargetPath): KeyedTargetObservation => ({
  target,
  rowKey: undefined,
});

/**
 * Classify what occupies a planned target path. The path is the source
 * itself, a symlink resolving to the source, or a file judged against its
 * recorded projection row by the shared whole-file decision. A differing file
 * AXM has no record of writing is unowned.
 */
const classifyTargetPath = (
  args: TargetPathObservationArgs,
): Effect.Effect<KeyedTargetObservation, never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    if (isSamePath(path, args.sourcePath, args.targetPath)) {
      return unkeyed(
        observed("owned-current", Option.isSome(yield* args.sourceContent) ? "file" : "none"),
      );
    }

    const linkTarget = yield* fs.readLink(args.targetPath).pipe(Effect.option);
    if (Option.isSome(linkTarget)) {
      const resolved = resolveLinkTarget(path, args.targetPath, linkTarget.value);
      const resolves = yield* fileExists(resolved);
      const direct = yield* linkClassificationEntry(resolved);
      // A link to the source's own path names one entry; resolving it again finds the same.
      const source = isSamePath(path, resolved, args.sourcePath)
        ? direct
        : yield* linkClassificationEntry(args.sourcePath);
      return unkeyed(
        observed(
          Option.isSome(direct) &&
            Option.isSome(source) &&
            direct.value.kind !== "symlink" &&
            direct.value.entryPath === source.value.entryPath
            ? "owned-current"
            : "unowned",
          resolves ? "symlink" : "broken-link",
        ),
      );
    }

    const targetRead = yield* readAdmittedFile(
      args.targetPath,
      args.workspaceRoot,
      args.nativeRoots,
    );
    // The path is no link, so the entry its admission found absent or a
    // directory is what probing the path would find.
    if (Option.isSome(targetRead) && targetRead.value.kind === "absent")
      return unkeyed(observed("absent", "none"));
    if (Option.isSome(targetRead) && targetRead.value.kind === "directory")
      return unkeyed(observed("unowned", "directory"));
    const targetContent = Option.flatMap(targetRead, (read) => read.content);
    if (Option.isNone(targetContent)) {
      const exists = yield* fs
        .exists(args.targetPath)
        .pipe(Effect.catch(() => Effect.succeed(true)));
      if (!exists) return unkeyed(observed("absent", "none"));
      const stat = yield* fs.stat(args.targetPath).pipe(Effect.option);
      return unkeyed(
        observed(
          "unowned",
          Option.isSome(stat) && stat.value.type === "Directory" ? "directory" : "file",
        ),
      );
    }
    const unit = yield* observedUnitPath(args.workspaceRoot, args.targetPath);
    return {
      target: yield* judgeTargetFile(
        args,
        unit,
        targetContent.value,
        Option.isSome(unit) ? yield* args.sourceContent : Option.none(),
      ),
      rowKey: unit,
    };
  });

/** Judge readable bytes at a target against its recorded row and the source. */
const judgeTargetFile = (
  args: TargetPathObservationArgs,
  unit: Option.Option<ManagedOutputPath>,
  targetContent: string,
  sourceContent: Option.Option<string>,
): Effect.Effect<ObservedTargetPath> =>
  Effect.gen(function* () {
    const recorded = recordedRow(args.rows, unit);
    if (Option.isNone(sourceContent) || Option.isNone(unit))
      // Without a source only AXM's last write can show the copy is unedited,
      // the same evidence the deletion guard uses.
      return Option.isSome(recorded)
        ? {
            ...observed("owned-drift", "copy"),
            lastWrite:
              (yield* managedOutputDigest(targetContent)) === recorded.value.row.output
                ? "matches"
                : "modified",
          }
        : observed("unowned", "file");
    const decision = yield* decideWholeFileWrite({
      recorded,
      gen: yield* copyGeneration(
        unit.value,
        args.sourceFileName,
        sourceContent.value,
        args.targetPath,
      ),
      bytes: Option.some(targetContent),
      rendered: sourceContent.value,
      replaceUnrecorded: false,
    });
    switch (decision._tag) {
      case "current":
        // Kept for a rewrite a preceding source write forces in the same
        // operation; currency itself never reads these bytes.
        return Option.isSome(recorded)
          ? {
              ...observed("owned-current", "copy"),
              lastWrite: yield* recordedOutputComparison(
                recorded.value,
                targetContent,
                sourceContent.value,
              ),
            }
          : observed("owned-current", "copy");
      case "write":
        return { ...observed("owned-drift", "copy"), lastWrite: decision.lastWrite };
      case "record":
        return observed("owned-unrecorded-identical", "copy");
      case "conflict":
        return { ...observed("unowned", "file"), lastWrite: "unrecorded" };
    }
  });

/** Classify a planned target path, for a caller that keys its rows itself. */
const observeTargetPath = (
  args: TargetPathObservationArgs,
): Effect.Effect<ObservedTargetPath, never, FileSystem.FileSystem | Path.Path> =>
  Effect.map(classifyTargetPath(args), ({ target }) => target);

/** One planned item's observation, before a prospective root decides whether it is kept. */
interface ObservedPlannedItem {
  readonly root: string;
  readonly agentId: string;
  /** Absent when the item is dropped from this observation. */
  readonly status: Option.Option<InstructionStatusItem>;
  /** An empty source would create or adopt an empty alias: kept only at a prospective root. */
  readonly emptyAlias: boolean;
  /** The target's row key when classifying it computed one; undefined otherwise. */
  readonly rowKey: Option.Option<ManagedOutputPath> | undefined;
}

const observePlannedItems = (args: {
  readonly nativeRoots: ReadonlyArray<string>;
  readonly workspaceRoot: string;
  readonly plan: InstructionProjectionPlan;
  readonly config: ResolvedInstructionsConfig;
  readonly symlinkSupported: boolean;
  readonly rows: InstructionManagedOutputRows;
  readonly prospectiveRoots: ReadonlyArray<string>;
}): Effect.Effect<ReadonlyArray<ObservedPlannedItem>, never, FileSystem.FileSystem | Path.Path> =>
  Effect.forEach(
    args.plan.items,
    (item) =>
      Effect.gen(function* () {
        const observedItem = (
          status: Option.Option<InstructionStatusItem>,
          emptyAlias: boolean,
          rowKey?: Option.Option<ManagedOutputPath>,
        ): ObservedPlannedItem => ({
          root: item.root,
          agentId: item.agentId,
          status,
          emptyAlias,
          rowKey,
        });
        if (item.action === "skip") {
          return observedItem(
            Option.some({
              root: item.root,
              agentId: item.agentId,
              agentName: item.agentName,
              sourceFile: item.sourcePath,
              targetFile: item.sourcePath,
              mechanism: "none",
              health: "unsupported",
              ownership: "absent",
              observedForm: "none",
              details:
                item.reason === "unknown-agent"
                  ? "Unknown agent ID."
                  : item.reason === "unverified-scope"
                    ? "The native instruction location for this scope is unverified."
                    : "Agent descriptor has no instruction-file convention.",
            } satisfies InstructionStatusItem),
            false,
          );
        }
        const mechanism =
          item.action === "native"
            ? "native"
            : item.action === "adapter"
              ? "adapter"
              : args.symlinkSupported
                ? "symlink"
                : "copy";
        const sourceContent = yield* readFileOption(
          item.sourcePath,
          args.workspaceRoot,
          args.nativeRoots,
        );
        // An adapter target is never written, so nothing there is AXM's to
        // own or collide with; only the source decides its health.
        const { target, rowKey } =
          item.action === "adapter"
            ? unkeyed(observed("absent", "none"))
            : yield* classifyTargetPath({
                workspaceRoot: args.workspaceRoot,
                nativeRoots: args.nativeRoots,
                sourcePath: item.sourcePath,
                targetPath: item.targetPath,
                sourceContent: Effect.succeed(sourceContent),
                sourceFileName: args.config.fileName,
                rows: args.rows,
              });
        // No content authorizes creating or adopting a new empty alias. Use
        // this same source/target observation for the plan, status and apply.
        const emptyAlias =
          item.action === "write" &&
          Option.isSome(sourceContent) &&
          sourceContent.value.length === 0 &&
          (target.ownership === "absent" || target.ownership === "owned-unrecorded-identical");
        if (emptyAlias && !args.prospectiveRoots.includes(item.root))
          return observedItem(Option.none(), true, rowKey);
        const sizeWarning =
          Option.isSome(sourceContent) && item.instructions.maxFileBytes !== undefined
            ? yield* instructionSizeWarning({
                workspaceRoot: args.workspaceRoot,
                source: item.sourcePath,
                content: sourceContent.value,
                agentIds: [item.agentId],
              })
            : undefined;
        const health = toInstructionHealth({
          sourceExists: Option.isSome(sourceContent),
          mechanism,
          ...target,
        });
        return observedItem(
          Option.some({
            root: item.root,
            agentId: item.agentId,
            agentName: item.agentName,
            sourceFile: item.sourcePath,
            targetFile: item.targetPath,
            mechanism,
            health,
            ownership: target.ownership,
            observedForm: target.observedForm,
            ...(target.lastWrite === undefined ? {} : { lastWrite: target.lastWrite }),
            ...(sizeWarning === undefined ? {} : { sizeWarning }),
            details: instructionDetails(item.instructions, health, target.ownership),
          } satisfies InstructionStatusItem),
          emptyAlias,
          rowKey,
        );
      }),
    { concurrency: 16 },
  );

/** A stale target and the row key its classification computed, if any. */
interface KeyedStaleTarget {
  readonly item: InstructionStatusItem;
  readonly rowKey: Option.Option<ManagedOutputPath> | undefined;
}

/**
 * Classify a registry-convention path the current plan does not desire. Only
 * evidence that AXM produced it makes it a stale target: a symlink that resolves
 * to the canonical file beside it — exactly what AXM writes — or a recorded
 * projection row at its path. Anything else is not AXM's and is left alone
 * without being reported; outside the plan there is no collision. A recorded
 * copy reads `owned-current` when the deletion guard would delete it and
 * `owned-drift` when it would be retained as modified.
 *
 * Aliases of an earlier canonical filename are not recognized here. That
 * transition runs through `axm instructions enable --file`, which removes the
 * previous configuration's owned aliases before the new plan is reconciled.
 */
const observeStaleCandidate = (
  candidate: InstructionTargetCandidate,
  sourceFileName: string,
  workspaceRoot: string,
  nativeRoots: ReadonlyArray<string>,
  rows: InstructionManagedOutputRows,
): Effect.Effect<Option.Option<KeyedStaleTarget>, never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const stale = (fields: {
      readonly sourceFile: string;
      readonly mechanism: "symlink" | "copy";
      readonly ownership: "owned-current" | "owned-drift";
      readonly observedForm: "symlink" | "broken-link" | "copy";
      readonly lastWrite?: "matches" | "modified";
    }): InstructionStatusItem => ({
      root: candidate.root,
      agentId: candidate.agentId,
      agentName: candidate.agentName,
      sourceFile: fields.sourceFile,
      targetFile: candidate.targetPath,
      mechanism: fields.mechanism,
      health: "stale",
      ownership: fields.ownership,
      observedForm: fields.observedForm,
      ...(fields.lastWrite === undefined ? {} : { lastWrite: fields.lastWrite }),
      details: STALE_TARGET_DETAILS,
    });

    const linkTarget = yield* fs.readLink(candidate.targetPath).pipe(Effect.option);
    if (Option.isSome(linkTarget)) {
      const resolved = resolveLinkTarget(path, candidate.targetPath, linkTarget.value);
      const direct = yield* resolveNativeEntry(resolved).pipe(Effect.option);
      const sourcePath = path.join(candidate.root, sourceFileName);
      // A link to the source's own path names one entry; resolving it again finds the same.
      const source = isSamePath(path, resolved, sourcePath)
        ? direct
        : yield* resolveNativeEntry(sourcePath).pipe(Effect.option);
      if (
        Option.isNone(direct) ||
        Option.isNone(source) ||
        direct.value.kind === "symlink" ||
        direct.value.entryPath !== source.value.entryPath
      ) {
        return Option.none();
      }
      const resolves = yield* fileExists(resolved);
      return Option.some({
        item: stale({
          sourceFile: resolved,
          mechanism: "symlink",
          ownership: "owned-current",
          observedForm: resolves ? "symlink" : "broken-link",
        }),
        rowKey: undefined,
      });
    }

    const content = yield* readFileOption(candidate.targetPath, workspaceRoot, nativeRoots);
    if (Option.isNone(content)) return Option.none();
    const rowKey = yield* observedUnitPath(workspaceRoot, candidate.targetPath);
    const recorded = recordedRow(rows, rowKey);
    if (Option.isNone(recorded)) return Option.none();
    const sourceFile = path.join(candidate.root, sourceFileName);
    const decision = yield* decideOutputDeletion({
      bytes: content,
      recorded,
      expectedRender: yield* readFileOption(sourceFile, workspaceRoot, nativeRoots),
      discardModified: false,
    });
    return Option.some({
      item: stale({
        sourceFile,
        mechanism: "copy",
        ownership: decision._tag === "delete" ? "owned-current" : "owned-drift",
        observedForm: "copy",
        lastWrite: decision._tag === "delete" ? "matches" : "modified",
      }),
      rowKey,
    });
  });

/** The alias region as found; `None` when its fences are malformed. */
const gitignoreRegion = (content: string): Option.Option<ManagedRegionState> =>
  Option.map(reconcilePatternList({ content, patterns: [] }), ({ state }) => state);

const managedGitignoreRegionState = (content: string): ManagedRegionState["state"] =>
  Option.match(gitignoreRegion(content), {
    onNone: () => "malformed",
    onSome: ({ state }) => state,
  });

/**
 * How the complete alias region in `content` compares with AXM's last write.
 * A body already equal to the new render also matches, so a merged lockfile
 * whose `output` lags never reports an unedited region as modified.
 */
const gitignoreLastWrite = (args: {
  readonly content: string;
  readonly patterns: ReadonlyArray<string>;
  readonly recorded: Option.Option<RecordedManagedOutputRow>;
}): Effect.Effect<Option.Option<"matches" | "modified" | "unrecorded">> =>
  Effect.gen(function* () {
    const reconciled = reconcilePatternList({ content: args.content, patterns: args.patterns });
    if (Option.isNone(reconciled) || reconciled.value.state.state !== "complete")
      return Option.none();
    if (Option.isNone(args.recorded)) return Option.some("unrecorded");
    const { state, writtenBody } = reconciled.value;
    return Option.some(
      (yield* managedOutputDigest(state.body)) === args.recorded.value.row.output ||
        writtenBody === state.body
        ? "matches"
        : "modified",
    );
  });

/** The `.gitignore` with the alias region rendered as `patterns`; `None` when it cannot be. */
const reconcileGitignorePatterns = (content: string, patterns: ReadonlyArray<string>) =>
  Option.map(reconcilePatternList({ content, patterns }), ({ updated }) => updated);

/** The row recording `raw`'s alias region, or its withdrawal once the region is gone. */
const gitignoreRowChange = (args: {
  readonly raw: string;
  readonly file: string;
  readonly patterns: ReadonlyArray<string>;
  readonly recorded: Option.Option<RecordedManagedOutputRow>;
}): Effect.Effect<Option.Option<ManagedOutputRowChange>> =>
  Effect.gen(function* () {
    const region = gitignoreRegion(args.raw);
    if (Option.isSome(region) && region.value.state === "complete")
      return Option.some({
        kind: INSTRUCTIONS_KIND,
        path: GITIGNORE_UNIT,
        row: {
          gen: yield* gitignoreGeneration(args.patterns, args.file),
          output: yield* managedOutputDigest(region.value.body),
        },
      });
    return Option.isSome(args.recorded) ? Option.some(withdrawRow(GITIGNORE_UNIT)) : Option.none();
  });

const instructionGitignorePath = (workspaceRoot: string) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    return path.join(workspaceRoot, ".gitignore");
  });

const unsafeGitignoreRegionFailure = (filePath: string): InstructionMaintenanceFailed =>
  new InstructionMaintenanceFailed({
    category: "conflict",
    detail: `Instruction reconciliation found malformed AXM region fences: ${filePath}`,
    suggestions: [
      {
        description: "Check who manages the instruction files and what changed",
        cmd: "axm instructions",
      },
    ],
  });

export const assertInstructionsGitignoreSafe = (workspaceRoot: string) =>
  Effect.gen(function* () {
    if (!(yield* isGitManaged(workspaceRoot))) return;
    const lexical = yield* instructionGitignorePath(workspaceRoot);
    const filePath = ignoreFilePath(yield* instructionContentAddress(workspaceRoot, lexical));
    const current = yield* readFileOption(filePath, workspaceRoot);
    const state = Option.isSome(current) ? managedGitignoreRegionState(current.value) : "absent";
    if (state !== "malformed") return;
    return yield* unsafeGitignoreRegionFailure(filePath);
  });

/**
 * {@link assertInstructionsGitignoreSafe} for a readiness check that directly
 * follows `snapshot`'s observation, with no write between. The observation's
 * own strict admission decides when it observed the working tree of this
 * workspace root and its early read admitted the same referent; anything else
 * is checked live.
 */
export const assertObservedInstructionsGitignoreSafe = (
  snapshot: Pick<InstructionProjectionSnapshot, "gitignoreAdmission">,
  workspaceRoot: string,
): Effect.Effect<void, InstructionMaintenanceFailed, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const observed = snapshot.gitignoreAdmission;
    if (
      observed === undefined ||
      observed.view !== "working-tree" ||
      observed.workspaceRoot !== workspaceRoot
    )
      return yield* assertInstructionsGitignoreSafe(workspaceRoot);
    if (!observed.gitManaged) return;
    if (Result.isFailure(observed.strict)) return yield* observed.strict.failure;
    const filePath = observed.strict.success;
    if (Option.isNone(observed.earlyReferent) || observed.earlyReferent.value !== filePath)
      return yield* assertInstructionsGitignoreSafe(workspaceRoot);
    if (observed.regionState !== "malformed") return;
    return yield* unsafeGitignoreRegionFailure(filePath);
  });

const workspaceRelativeGitPath = (args: {
  readonly path: Path.Path;
  readonly workspaceRoot: string;
  readonly targetPath: string;
}): string => {
  const relative = args.path.relative(args.workspaceRoot, args.targetPath);
  return args.path.sep === "/" ? relative : relative.split(args.path.sep).join("/");
};

const GITIGNORE_LITERAL_CHARACTERS = new Set(["\\", "*", "?", "[", "]", " "]);

const escapeGitignoreLiteral = (value: string): string =>
  [...value]
    .map((character) =>
      GITIGNORE_LITERAL_CHARACTERS.has(character) ? `\\${character}` : character,
    )
    .join("");

const desiredGitignorePatterns = (args: {
  readonly enabled: boolean;
  readonly path: Path.Path;
  readonly workspaceRoot: string;
  readonly plan: InstructionProjectionPlan;
}): ReadonlyArray<string> =>
  args.enabled
    ? [
        ...new Set(
          args.plan.items.flatMap((item) =>
            item.action === "write"
              ? [
                  `/${escapeGitignoreLiteral(
                    workspaceRelativeGitPath({
                      path: args.path,
                      workspaceRoot: args.workspaceRoot,
                      targetPath: item.targetPath,
                    }),
                  )}`,
                ]
              : [],
          ),
        ),
      ].sort()
    : [];

/** The `.gitignore` status with the facts its early read established. */
interface ObservedInstructionsGitignore {
  readonly status: InstructionsGitignoreStatus;
  readonly gitManaged: boolean;
  readonly earlyReferent: Option.Option<string>;
  readonly regionState: ManagedRegionState["state"];
}

const observeInstructionsGitignore = (args: {
  readonly workspaceRoot: string;
  readonly plan: InstructionProjectionPlan;
  readonly config: ResolvedInstructionsConfig;
  /** True only when the supplied filesystem is a snapshot of the Git index. */
  readonly gitIndexView: boolean;
  readonly rows: InstructionManagedOutputRows;
}): Effect.Effect<ObservedInstructionsGitignore, never, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = yield* instructionGitignorePath(args.workspaceRoot);
    const gitManaged = yield* isGitManaged(args.workspaceRoot);
    if (!gitManaged) {
      return {
        status: {
          file,
          present: false,
          managed: false,
          desired: false,
          current: true,
          trackedAliases: [],
        },
        gitManaged,
        earlyReferent: Option.none<string>(),
        regionState: "absent",
      };
    }

    const early = yield* readAdmittedFile(file, args.workspaceRoot);
    const currentContent = Option.flatMap(early, (read) => read.content);
    const writeTargets = args.plan.items
      .flatMap((item) =>
        item.action === "write"
          ? [
              {
                targetPath: item.targetPath,
                relativePath: workspaceRelativeGitPath({
                  path,
                  workspaceRoot: args.workspaceRoot,
                  targetPath: item.targetPath,
                }),
              },
            ]
          : [],
      )
      .filter(
        (target, index, targets) =>
          targets.findIndex((candidate) => candidate.targetPath === target.targetPath) === index,
      )
      .sort((left, right) => left.relativePath.localeCompare(right.relativePath));
    const trackedAliases =
      args.config.gitignoreAliases && args.gitIndexView
        ? (yield* Effect.forEach(writeTargets, (target) =>
            fs.exists(target.targetPath).pipe(
              Effect.catch(() => Effect.succeed(false)),
              Effect.map((exists) => ({ ...target, exists })),
            ),
          ))
            .filter(({ exists }) => exists)
            .map(({ relativePath }) => relativePath)
        : [];
    const currentRegionState = Option.isSome(currentContent)
      ? managedGitignoreRegionState(currentContent.value)
      : "absent";
    const complete = currentRegionState === "complete";
    const patterns = desiredGitignorePatterns({
      enabled: args.config.gitignoreAliases,
      path,
      workspaceRoot: args.workspaceRoot,
      plan: args.plan,
    });
    const desired = patterns.length > 0;
    const recorded = Option.fromNullishOr(args.rows.get(GITIGNORE_UNIT));
    // Currency is the recorded generation, never the region's bytes: a
    // reformatted region stays current until its patterns change.
    const current =
      currentRegionState !== "malformed" &&
      (desired
        ? projectionIsCurrent(recorded, yield* gitignoreGeneration(patterns, file), complete)
        : currentRegionState === "absent");
    const lastWrite =
      current || Option.isNone(currentContent)
        ? Option.none()
        : yield* gitignoreLastWrite({ content: currentContent.value, patterns, recorded });
    return {
      status: {
        file,
        present: Option.isSome(currentContent),
        managed: complete,
        desired,
        trackedAliases,
        current,
        ...Option.match(lastWrite, {
          onNone: () => ({}),
          onSome: (value) => ({ lastWrite: value }),
        }),
      },
      gitManaged,
      // A referent whose bytes could not be read decides nothing for readiness.
      earlyReferent: Option.flatMap(early, (read) =>
        read.readable && Option.isNone(read.content)
          ? Option.none<string>()
          : Option.some(read.referentPath),
      ),
      regionState: currentRegionState,
    };
  });

const uniqueEffects = (
  effects: ReadonlyArray<InstructionProjectionEffect>,
): ReadonlyArray<InstructionProjectionEffect> => {
  const byPath = new Map<string, InstructionProjectionEffect>();
  for (const effect of effects) byPath.set(effect.path, effect);
  return [...byPath.values()].sort((left, right) => left.path.localeCompare(right.path));
};

export type PlannedInstructionChange =
  | {
      readonly kind: "target";
      readonly item: InstructionStatusItem;
      readonly change: "created" | "updated";
    }
  | { readonly kind: "stale"; readonly item: InstructionStatusItem; readonly change: "removed" }
  | {
      readonly kind: "owned-alias";
      readonly item: InstructionStatusItem;
      readonly change: "removed";
    }
  | { readonly kind: "gitignore"; readonly path: string; readonly change: "created" | "updated" }
  /** Unrecorded bytes already equal the source; only the projection row is written. */
  | { readonly kind: "record"; readonly item: InstructionStatusItem; readonly change: "recorded" };

/** A differing unrecorded file the caller explicitly asked AXM to overwrite. */
export const replaceableUnrecorded = (
  snapshot: Pick<InstructionProjectionSnapshot, "replaceUnrecorded">,
  item: InstructionStatusItem,
): boolean =>
  snapshot.replaceUnrecorded && item.ownership === "unowned" && item.observedForm === "file";

/** One decision for preview and apply; see docs/architecture/workspace/instruction-files.md:
 * a dry run names exactly the targets a real run would write and remove. */
const plannedInstructionChanges = (
  snapshot: InstructionProjectionSnapshot,
  mode: "reconcile" | "remove",
  /** Canonical physical paths and aliases a preceding region write will change. */
  sourceWrites: ReadonlyArray<string> = [],
): ReadonlyArray<PlannedInstructionChange> => {
  const stale: ReadonlyArray<PlannedInstructionChange> = snapshot.status.staleTargets.map(
    (item) => ({
      kind: "stale",
      item,
      change: "removed",
    }),
  );
  if (mode === "remove") {
    return [
      ...snapshot.status.items.flatMap((item): ReadonlyArray<PlannedInstructionChange> =>
        isProjectedTarget(item) &&
        (item.ownership === "owned-current" || item.ownership === "owned-drift") &&
        item.sourceFile !== item.targetFile
          ? [{ kind: "owned-alias", item, change: "removed" }]
          : [],
      ),
      ...stale,
      ...(snapshot.gitignore.managed
        ? [
            {
              kind: "gitignore" as const,
              path: snapshot.gitignore.file,
              change: "updated" as const,
            },
          ]
        : []),
    ];
  }
  return [
    ...stale,
    ...snapshot.status.items.flatMap((item): ReadonlyArray<PlannedInstructionChange> => {
      if (
        !isProjectedTarget(item) ||
        (item.health === "missing-source" && !sourceWrites.includes(item.sourceFile))
      )
        return [];
      if (item.ownership === "unowned" && !replaceableUnrecorded(snapshot, item)) return [];
      if (
        item.ownership === "owned-unrecorded-identical" &&
        !sourceWrites.includes(item.sourceFile)
      )
        return [{ kind: "record", item, change: "recorded" }];
      if (
        item.ownership === "owned-current" &&
        item.observedForm !== "broken-link" &&
        !(item.observedForm === "copy" && sourceWrites.includes(item.sourceFile))
      )
        return [];
      return [
        {
          kind: "target",
          item,
          change: item.observedForm === "none" ? "created" : "updated",
        },
      ];
    }),
    ...(snapshot.gitignore.current
      ? []
      : [
          {
            kind: "gitignore" as const,
            path: snapshot.gitignore.file,
            change: snapshot.gitignore.present ? ("updated" as const) : ("created" as const),
          },
        ]),
  ];
};

/**
 * A recorded copy edited since AXM wrote it is retained by the deletion guard,
 * not removed, unless the caller asked to discard modified output; only its
 * row is withdrawn.
 */
const retainedRemoval = (
  snapshot: Pick<InstructionProjectionSnapshot, "discardModified">,
  change: PlannedInstructionChange,
): boolean =>
  (change.kind === "stale" || change.kind === "owned-alias") &&
  change.item.lastWrite === "modified" &&
  !snapshot.discardModified;

/** The replaced-bytes comparison a preview reports; a created file replaces nothing. */
const effectLastWrite = (
  item: InstructionStatusItem,
  change: "created" | "updated" | "removed",
): Pick<InstructionProjectionEffect, "lastWrite"> =>
  change === "created" || item.lastWrite === undefined || item.lastWrite === "absent"
    ? {}
    : { lastWrite: item.lastWrite };

const instructionChangeEffect =
  (snapshot: Pick<InstructionProjectionSnapshot, "discardModified" | "gitignore">) =>
  (change: PlannedInstructionChange): ReadonlyArray<InstructionProjectionEffect> =>
    change.kind === "record" || retainedRemoval(snapshot, change)
      ? []
      : change.kind === "gitignore"
        ? [
            {
              path: change.path,
              change: change.change,
              ...(change.change === "created" || snapshot.gitignore.lastWrite === undefined
                ? {}
                : { lastWrite: snapshot.gitignore.lastWrite }),
            },
          ]
        : [
            {
              path: change.item.targetFile,
              change: change.change,
              ...effectLastWrite(change.item, change.change),
            },
          ];

/** Exact durable paths a reconciliation from this observation will touch. */
export const instructionProjectionEffects = (
  snapshot: InstructionProjectionSnapshot,
  sourceWrites: ReadonlyArray<string> = [],
): ReadonlyArray<InstructionProjectionEffect> =>
  uniqueEffects(
    plannedInstructionChanges(snapshot, "reconcile", sourceWrites).flatMap(
      instructionChangeEffect(snapshot),
    ),
  );

/**
 * Whether reconciling this observation changes recorded projection rows
 * without touching any native file: an identical copy to record, or a row
 * nothing accounts for any more.
 */
export const instructionProjectionRecordsRows = (
  snapshot: InstructionProjectionSnapshot,
): boolean =>
  snapshot.orphanRows.length > 0 ||
  plannedInstructionChanges(snapshot, "reconcile").some(
    (change) => change.kind === "record" || retainedRemoval(snapshot, change),
  );

/** Exact durable paths disabling this observed projection will touch. */
export const instructionProjectionRemovalEffects = (
  snapshot: InstructionProjectionSnapshot,
): ReadonlyArray<InstructionProjectionEffect> =>
  uniqueEffects(
    plannedInstructionChanges(snapshot, "remove").flatMap(instructionChangeEffect(snapshot)),
  );

/**
 * Describe native locations affected by reconciling or removing an observed instruction
 * projection.
 */
export const instructionProjectionNativeLocations = (
  snapshot: InstructionProjectionSnapshot,
  mode: "reconcile" | "remove",
  sourceWrites: ReadonlyArray<string> = [],
) => {
  const changes = plannedInstructionChanges(snapshot, mode, sourceWrites).flatMap(
    instructionChangeEffect(snapshot),
  );
  return instructionChangeLocations({
    snapshot,
    before: snapshot,
    written: changes.filter((change) => change.change !== "removed").map((change) => change.path),
    removed: changes.filter((change) => change.change === "removed").map((change) => change.path),
  });
};

export interface ObserveInstructionProjectionArgs {
  readonly workspaceRoot: string;
  readonly scope: WorkspaceScope;
  readonly configuredAgents: ReadonlyArray<string>;
  readonly config: ResolvedInstructionsConfig;
  readonly nativeDirectoryInputs?: NativeDirectoryInputs;
  readonly eligibleAgentIds?: ReadonlyArray<string>;
  /** Physical entry routes proven absent from the prior configured readership. */
  readonly eligibleTargets?: ReadonlyArray<string>;
  /**
   * The configured agents before this change. When each of them is still
   * configured, the snapshot carries `priorRouteTargets`: the target paths an
   * observation of that membership alone, without this change's prospective or
   * withdrawn sources, would plan.
   */
  readonly priorConfiguredAgents?: ReadonlyArray<string>;
  readonly symlinkSupported?: boolean;
  /** Canonical roots this proposed closure will create; their sources still observe as missing. */
  readonly prospectiveRoots?: ReadonlyArray<string>;
  /** Sources withdrawn by a region owner in this transition, never inferred from absence. */
  readonly withdrawnSources?: ReadonlyArray<string>;
  /** True only when the supplied filesystem is a snapshot of the Git index. */
  readonly gitIndexView?: boolean;
  /**
   * Recorded `instructions` projection rows. Callers read them before
   * observing, so a lockfile this CLI cannot read fails before any write.
   */
  readonly rows: InstructionManagedOutputRows;
  /** Overwrite a differing file at a planned copy path that AXM has no record of writing. */
  readonly replaceUnrecorded?: boolean;
  /** Delete recorded copies even when they were modified since AXM last wrote them. */
  readonly discardModified?: boolean;
}

/**
 * The target paths an observation of only the prior membership would plan,
 * from this observation's own facts. Discovery does not depend on the agents,
 * and every planned item is a pure function of its root and agent, so for a
 * prior membership this observation contains, its roots are this
 * observation's discovered roots plus the workspace root where a prior agent's
 * alias evidence or recorded route adds it, and its kept items are those this
 * observation observed without an empty alias. No prospective root keeps an
 * empty alias there. Undefined when no prior membership was asked for, when a
 * prior agent is no longer configured, or when an item was not observed here.
 */
const priorRouteTargetsFrom = (args: {
  readonly configuredAgents: ReadonlyArray<string>;
  readonly priorConfiguredAgents: ReadonlyArray<string> | undefined;
  readonly treeRoots: ReadonlyArray<string>;
  readonly aliasEvidence: ReadonlyArray<InstructionTargetCandidate>;
  readonly recordedRootsFor: (configuredAgents: ReadonlyArray<string>) => ReadonlyArray<string>;
  readonly planFor: (
    roots: ReadonlyArray<string>,
    configuredAgents: ReadonlyArray<string>,
  ) => InstructionProjectionPlan;
  readonly observedItems: ReadonlyArray<ObservedPlannedItem>;
}): ReadonlyArray<string> | undefined => {
  const prior = args.priorConfiguredAgents;
  if (prior === undefined || !prior.every((agent) => args.configuredAgents.includes(agent)))
    return undefined;
  const roots = [
    ...new Set([
      ...args.treeRoots,
      ...args.aliasEvidence
        .filter((candidate) => prior.includes(candidate.agentId))
        .map((candidate) => candidate.root),
      ...args.recordedRootsFor(prior),
    ]),
  ];
  const targets: Array<string> = [];
  for (const item of args.planFor(roots, prior).items) {
    if (item.action === "skip") continue;
    const observedItem = args.observedItems.find(
      (candidate) => candidate.root === item.root && candidate.agentId === item.agentId,
    );
    if (observedItem === undefined) return undefined;
    if (!observedItem.emptyAlias) targets.push(item.targetPath);
  }
  return targets;
};

/**
 * Build the command-scoped snapshot: discover roots and alias candidates in
 * one walk, expand the plan, then read target, stale-candidate, and
 * `.gitignore` facts against it. Call it once per command and derive every
 * view from the result; call it again after writing to read the outcome back.
 */
export const observeInstructionProjection = (
  args: ObserveInstructionProjectionArgs,
): Effect.Effect<
  InstructionProjectionSnapshot,
  never,
  FileSystem.FileSystem | Path.Path | NativeEntryRemoval
> =>
  args.symlinkSupported === undefined
    ? withInstructionProjectionCapability(args.workspaceRoot, (supported) =>
        readInstructionProjection(args, supported),
      )
    : readInstructionProjection(args, args.symlinkSupported);

const readInstructionProjection = (
  args: ObserveInstructionProjectionArgs,
  symlinkSupported: boolean,
) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const nativeRoots = nativeAuthorityRoots(
      path,
      args,
      args.nativeDirectoryInputs ?? { skillsDirectoryOverrides: {} },
    );
    const tree = yield* discoverInstructionTree(
      args.workspaceRoot,
      args.config.fileName,
      args.scope,
      args.nativeDirectoryInputs,
    );
    const planFor = (roots: ReadonlyArray<string>, configuredAgents: ReadonlyArray<string>) =>
      buildInstructionProjectionPlan({
        roots,
        scope: args.scope,
        ...(args.nativeDirectoryInputs === undefined
          ? {}
          : { nativeDirectoryInputs: args.nativeDirectoryInputs }),
        configuredAgents,
        sourceFileName: args.config.fileName,
        path,
      });
    const recordedRootsFor = (configuredAgents: ReadonlyArray<string>) => {
      const routes = planFor([args.workspaceRoot], configuredAgents);
      return [...args.rows.keys()].flatMap((key) =>
        routes.items.flatMap((item) => {
          if (item.action === "skip") return [];
          const relative = path
            .relative(args.workspaceRoot, item.targetPath)
            .split(path.sep)
            .join("/");
          return key === relative ? [args.workspaceRoot] : [];
        }),
      );
    };
    const recordedRoots = recordedRootsFor(args.configuredAgents);
    const aliasEvidence = yield* Effect.filter(
      tree.candidates.filter(
        (candidate) =>
          !tree.roots.includes(args.workspaceRoot) &&
          candidate.root === args.workspaceRoot &&
          args.configuredAgents.includes(candidate.agentId),
      ),
      (candidate) =>
        Effect.gen(function* () {
          const entry = yield* resolveNativeEntry(candidate.targetPath).pipe(Effect.option);
          if (Option.isNone(entry) || entry.value.kind !== "file") return true;
          const content = yield* readFileOption(
            candidate.targetPath,
            args.workspaceRoot,
            nativeRoots,
          );
          // Empty unrecorded files establish neither content nor historical projection.
          return Option.isNone(content) || content.value.length > 0;
        }),
    );
    const roots = [
      ...new Set([
        ...tree.roots,
        ...aliasEvidence.map((candidate) => candidate.root),
        ...recordedRoots,
        ...(args.prospectiveRoots ?? []),
      ]),
    ].filter(
      (root) =>
        tree.roots.includes(root) ||
        (args.prospectiveRoots ?? []).includes(root) ||
        !(args.withdrawnSources ?? []).includes(path.resolve(root, args.config.fileName)),
    );
    const proposed = planFor(roots, args.configuredAgents);
    // The planned items and the missing-source check share their content
    // admissions: nothing writes between them, and every kept path is admitted
    // again by its witness below. The stale-candidate stage between them and
    // every other read admit fresh.
    const { observedItems, items, plan, staleTargets, missingSources, keyedTargets } =
      yield* withInstructionAdmissionCells((share) =>
        Effect.gen(function* () {
          const observedItems = yield* share(
            observePlannedItems({
              workspaceRoot: args.workspaceRoot,
              nativeRoots,
              plan: proposed,
              config: args.config,
              symlinkSupported,
              rows: args.rows,
              prospectiveRoots: args.prospectiveRoots ?? [],
            }),
          );
          // Each reported item stays paired with the row key its classification computed.
          const keyedItems = observedItems.flatMap(({ status, rowKey }) =>
            Option.isSome(status) ? [{ item: status.value, rowKey }] : [],
          );
          const items = keyedItems.map(({ item }) => item);
          const plan = {
            ...proposed,
            items: proposed.items.filter(
              (item) =>
                item.action === "skip" ||
                items.some(
                  (observed) => observed.root === item.root && observed.agentId === item.agentId,
                ),
            ),
          };
          const desiredTargets = new Set(
            proposed.items.flatMap((item) =>
              item.action === "skip" ? [] : [path.resolve(item.targetPath)],
            ),
          );
          // Candidates are only the alias names actually present at visited
          // directories — a handful in practice — so sequential classification adds
          // no fan-out beyond the walk and keeps the reported order deterministic.
          const keyedStaleTargets = (yield* Effect.forEach(
            tree.candidates.filter(
              (candidate) => !desiredTargets.has(path.resolve(candidate.targetPath)),
            ),
            (candidate) =>
              observeStaleCandidate(
                candidate,
                args.config.fileName,
                args.workspaceRoot,
                nativeRoots,
                args.rows,
              ),
            { concurrency: 1 },
          ))
            .filter(Option.isSome)
            .map((item) => item.value);
          const staleTargets = keyedStaleTargets.map(({ item }) => item);
          const missingSources = (yield* share(
            Effect.forEach(plan.roots, (root) =>
              readFileOption(path.join(root, args.config.fileName), args.workspaceRoot).pipe(
                Effect.map((content) =>
                  Option.isSome(content) ? [] : [path.join(root, args.config.fileName)],
                ),
              ),
            ),
          )).flat();
          return {
            observedItems,
            items,
            plan,
            staleTargets,
            missingSources,
            keyedTargets: [...keyedItems, ...keyedStaleTargets],
          };
        }),
      );
    const priorRouteTargets = priorRouteTargetsFrom({
      configuredAgents: args.configuredAgents,
      priorConfiguredAgents: args.priorConfiguredAgents,
      treeRoots: tree.roots,
      aliasEvidence,
      recordedRootsFor,
      planFor,
      observedItems,
    });
    const gitignore = yield* observeInstructionsGitignore({
      workspaceRoot: args.workspaceRoot,
      plan,
      config: args.config,
      gitIndexView: args.gitIndexView === true,
      rows: args.rows,
    });
    // A row is kept only while a copy it records is still observed or about
    // to be written; links, the canonical file, and vanished paths need none.
    // A target whose classification already keyed it reuses that key.
    const recordedCopies = new Set(
      (yield* Effect.forEach(
        keyedTargets.filter(
          ({ item }) =>
            isProjectedTarget(item) &&
            (item.observedForm === "copy" ||
              item.observedForm === "none" ||
              item.ownership === "unowned"),
        ),
        ({ item, rowKey }) =>
          (rowKey === undefined
            ? observedUnitPath(args.workspaceRoot, item.targetFile)
            : Effect.succeed(rowKey)
          ).pipe(Effect.map(Option.toArray)),
      )).flat(),
    );
    // The `.gitignore` row outlives its region only when no region is wanted
    // and none is left to remove; withdrawing it then writes no file.
    const orphanRows = [...args.rows.keys()]
      .filter((unit) =>
        unit === GITIGNORE_UNIT
          ? !gitignore.status.desired && !gitignore.status.managed && gitignore.status.current
          : !recordedCopies.has(unit),
      )
      .sort((left, right) => left.localeCompare(right, "en"));
    const witnessPaths = [
      ...new Set([
        ...plan.items.flatMap((item) =>
          item.action === "skip"
            ? []
            : item.action === "adapter"
              ? [item.sourcePath]
              : [item.sourcePath, item.targetPath],
        ),
        ...staleTargets.flatMap((item) => [item.sourceFile, item.targetFile]),
        gitignore.status.file,
      ]),
    ].sort();
    const witnesses = yield* Effect.forEach(witnessPaths, (target) =>
      instructionWitness(args.workspaceRoot, target, undefined, nativeRoots).pipe(
        Effect.map((witness) => ({ path: target, ...witness })),
      ),
    );
    const gitignoreView: "working-tree" | "git-index" =
      args.gitIndexView === true ? "git-index" : "working-tree";
    const strictIgnore = yield* Effect.result(
      instructionContentAddress(args.workspaceRoot, gitignore.status.file),
    );
    const ignorePhysical = Result.isSuccess(strictIgnore)
      ? ignoreFilePath(strictIgnore.success)
      : gitignore.status.file;
    return {
      workspaceRoot: args.workspaceRoot,
      scope: args.scope,
      nativeRoots,
      witnesses,
      eligibleAgentIds: args.eligibleAgentIds ?? [],
      ...(args.eligibleTargets === undefined ? {} : { eligibleTargets: args.eligibleTargets }),
      ...(priorRouteTargets === undefined ? {} : { priorRouteTargets }),
      nativeLocations: [
        ...(yield* observeInstructionNativeLocations({
          workspaceRoot: args.workspaceRoot,
          scope: args.scope,
          roots: plan.roots,
          items: [...items, ...staleTargets],
          configuredAgentIds: args.configuredAgents,
          ...(args.nativeDirectoryInputs === undefined
            ? {}
            : { nativeDirectoryInputs: args.nativeDirectoryInputs }),
        })),
        ...(gitignore.status.managed || gitignore.status.desired
          ? [
              {
                scope: args.scope,
                address: {
                  kind: "region" as const,
                  path: ignorePhysical,
                  region: "instruction-aliases",
                },
                aliases: [gitignore.status.file],
                configuredConsumers: [],
                potentialReaders: [],
                policyReasons: ["instruction-alias-ignore"],
                ownership: gitignore.status.managed ? ("owned" as const) : ("absent" as const),
                state: gitignore.status.managed ? ("unchanged" as const) : ("absent" as const),
                mechanism: "managed-region" as const,
                availability: [],
              },
            ]
          : []),
      ],
      plan,
      symlinkSupported,
      rows: args.rows,
      orphanRows,
      replaceUnrecorded: args.replaceUnrecorded === true,
      discardModified: args.discardModified === true,
      status: {
        enabled: true,
        sourceFileName: args.config.fileName,
        gitignoreAliases: args.config.gitignoreAliases,
        roots: plan.roots,
        missingSources,
        items,
        staleTargets,
      },
      gitignore: gitignore.status,
      gitignoreAdmission: {
        gitManaged: gitignore.gitManaged,
        view: gitignoreView,
        workspaceRoot: args.workspaceRoot,
        strict: Result.map(strictIgnore, ignoreFilePath),
        earlyReferent: gitignore.earlyReferent,
        regionState: gitignore.regionState,
      },
    };
  }).pipe(withInstructionReadCells);

// -----------------------------------------------------------------------------
// Views over a snapshot — pure.
// -----------------------------------------------------------------------------

/** Rows whose target AXM writes: a distinct alias file realized by symlink or copy. */
const isProjectedTarget = (item: InstructionStatusItem): boolean =>
  item.mechanism === "symlink" || item.mechanism === "copy";

const unownedInstructionTargets = (
  snapshot: Pick<InstructionProjectionSnapshot, "status" | "replaceUnrecorded">,
  action: "overwrite" | "remove",
): ReadonlyArray<InstructionStatusItem> =>
  snapshot.status.items.filter(
    (item) =>
      isProjectedTarget(item) &&
      item.ownership === "unowned" &&
      (action === "remove" || !replaceableUnrecorded(snapshot, item)),
  );

/**
 * Refuse unowned planned targets. The detail names `--replace-unrecorded` only
 * when the invocation's command offers it.
 */
const unownedTargetsFailure = (
  blockers: ReadonlyArray<InstructionStatusItem>,
  action: "overwrite" | "remove",
): Effect.Effect<never, InstructionMaintenanceFailed> =>
  Effect.flatMap(ManagedOutputOverrides, (posture) => {
    const files = blockers.filter((item) => item.observedForm === "file");
    const replaceable = action === "overwrite" && files.length === blockers.length;
    const remedy =
      posture.replaceUnrecorded === false
        ? `Rerun with ${REPLACE_UNRECORDED_FLAG} to overwrite it, or move the file aside`
        : "Move the file aside to let AXM write it";
    return Effect.fail(
      new InstructionMaintenanceFailed({
        category: "conflict",
        ...(replaceable
          ? {
              problem: {
                code: "projection-output-unrecorded" as const,
                paths: blockers.map((item) => item.targetFile),
              },
            }
          : {}),
        detail: replaceable
          ? `${blockers
              .map((item) => item.targetFile)
              .join(", ")} differs and AXM has no record of writing it. ${remedy}`
          : `Sync would ${action} instruction files with unknown ownership: ${blockers
              .map((item) => item.targetFile)
              .join(", ")}`,
        suggestions: [
          {
            description: "Check who manages the instruction files and what changed",
            cmd: "axm instructions",
          },
        ],
      }),
    );
  });

/**
 * Whether every projected target with a canonical source is current, every
 * copy is recorded, no owned residue or orphaned row remains, and the managed
 * `.gitignore` region is current. Rows whose source is missing are not judged
 * here: nothing can be written for them, and the caller decides whether a
 * missing canonical file is its concern — the sync plan treats it as work,
 * `axm lint --fix` leaves it to its author.
 */
export const instructionProjectionIsCurrent = (snapshot: InstructionProjectionSnapshot): boolean =>
  snapshot.status.items.every(
    (item) =>
      !isProjectedTarget(item) ||
      ((item.health === "ok" || item.health === "missing-source") &&
        item.ownership !== "owned-unrecorded-identical"),
  ) &&
  snapshot.status.staleTargets.length === 0 &&
  snapshot.orphanRows.length === 0 &&
  snapshot.gitignore.current;

/**
 * The hard blocker every mutation shares: a differing file AXM has no record
 * of writing at a planned target stops the whole operation before any write,
 * unless the caller asked to replace unrecorded files.
 */
export const assertInstructionTargetsSafe = (
  snapshot: Pick<InstructionProjectionSnapshot, "status" | "replaceUnrecorded">,
): Effect.Effect<void, InstructionMaintenanceFailure> =>
  Effect.gen(function* () {
    const blockers = unownedInstructionTargets(snapshot, "overwrite");
    if (blockers.length === 0) return;
    return yield* unownedTargetsFailure(blockers, "overwrite");
  });

// -----------------------------------------------------------------------------
// Mutation — decisions come from the snapshot; results come from reading back.
// -----------------------------------------------------------------------------

const writeFile = (filePath: string, content: string) =>
  Effect.uninterruptible(
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const existed = yield* fs.exists(filePath).pipe(
        Effect.mapError(
          (error) =>
            new InstructionMaintenanceFailed({
              category: "internal",
              detail: `Failed to inspect instruction file: ${filePath}`,
              cause: error,
            }),
        ),
      );
      yield* protectCreatedAncestors(fs, path, path.dirname(filePath));
      yield* protectWorkspacePath(filePath);
      yield* fs.makeDirectory(path.dirname(filePath), { recursive: true }).pipe(
        Effect.mapError(
          (error) =>
            new InstructionMaintenanceFailed({
              category: "internal",
              detail: `Failed to create instruction-file directory: ${path.dirname(filePath)}`,
              cause: error,
            }),
        ),
      );
      yield* writeFilePreservingIdentity(fs, {
        targetPath: filePath,
        content,
        onPublished: (publication) =>
          recordFilePublication(
            { path: filePath, change: existed ? "modified" : "created" },
            publication,
          ),
        mapError: (error) =>
          new InstructionMaintenanceFailed({
            category: "internal",
            detail: `Failed to write instruction file: ${filePath}`,
            cause: error,
          }),
      });
    }),
  );

const insertionFailure = (cause: unknown) =>
  new InstructionMaintenanceFailed({
    category: "conflict",
    detail: "Instruction container ownership could not be preserved",
    cause,
  });

const aliasDirectoryUnit = (target: string) =>
  JSON.stringify(["instruction-alias-directories", target]);

const removeTargetFile = (targetPath: string, cleanupDirectories = true) =>
  Effect.gen(function* () {
    const authority = yield* NativeWriteAuthority;
    yield* retireWorkspacePath(targetPath).pipe(
      Effect.mapError(
        (cause) =>
          new InstructionMaintenanceFailed({
            category: "internal",
            detail: `Failed to remove managed instruction target: ${targetPath}`,
            cause,
          }),
      ),
    );
    if (cleanupDirectories)
      yield* authority
        .retireCreatedDirectories({ path: targetPath, unit: aliasDirectoryUnit(targetPath) })
        .pipe(Effect.mapError(insertionFailure));
  });

interface PreparedInstructionTarget extends InstructionStatusItem {
  readonly observedPaths: ReadonlyArray<string>;
  /** The planned (lexical) source paths; `sourceFile` is their physical referent. */
  readonly sourcePaths: ReadonlyArray<string>;
  /** The row key of the planned (lexical) target. */
  readonly unit: Option.Option<ManagedOutputPath>;
}

/**
 * Resolve entries, recheck each target against the decision its change was
 * planned from, and negotiate every shared target before writing. A target
 * observed differently than planned refuses the whole operation.
 */
const preparePhysicalInstructionTargets = (
  snapshot: InstructionProjectionSnapshot,
  items: ReadonlyArray<InstructionStatusItem>,
  purpose: "write" | "record" | "remove",
) =>
  // Items sharing a source read it once; every read precedes any write.
  Effect.gen(function* () {
    const { workspaceRoot, nativeRoots } = snapshot;
    const targets = new Map<string, PreparedInstructionTarget>();
    for (const item of items) {
      const { address } = yield* assertNativeMutationWithinRoots(
        nativeRoots ?? [workspaceRoot],
        item.targetFile,
        "entry",
        workspaceRoot,
      );
      const { address: source } = yield* assertNativeMutationWithinRoots(
        nativeRoots ?? [workspaceRoot],
        item.sourceFile,
        "content",
        workspaceRoot,
      );
      const sourceFile = source.referentPath ?? source.entryPath;
      const current = yield* observeTargetPath({
        workspaceRoot,
        ...(nativeRoots === undefined ? {} : { nativeRoots }),
        sourcePath: sourceFile,
        targetPath: address.entryPath,
        sourceFileName: snapshot.status.sourceFileName,
        sourceContent: readFileOption(sourceFile, workspaceRoot, nativeRoots),
        rows: snapshot.rows,
      });
      if (
        current.ownership === "unowned" &&
        (purpose !== "write" || !replaceableUnrecorded(snapshot, { ...item, ...current }))
      )
        return yield* unownedTargetsFailure(
          [{ ...item, ...current }],
          purpose === "remove" ? "remove" : "overwrite",
        );
      if (purpose === "record" && current.ownership !== "owned-unrecorded-identical")
        return yield* new InstructionMaintenanceFailed({
          category: "conflict",
          detail: `Instruction input changed after observation: ${item.targetFile}`,
        });
      const prior = targets.get(address.entryPath);
      if (
        prior !== undefined &&
        (prior.sourceFile !== sourceFile || prior.mechanism !== item.mechanism)
      ) {
        return yield* new InstructionMaintenanceFailed({
          category: "conflict",
          detail: `Instruction consumers require incompatible content at ${address.entryPath}`,
        });
      }
      targets.set(address.entryPath, {
        ...item,
        ...current,
        targetFile: address.entryPath,
        sourceFile,
        observedPaths: [...(prior?.observedPaths ?? []), item.targetFile, item.sourceFile],
        sourcePaths: [...(prior?.sourcePaths ?? []), item.sourceFile],
        // Keyed from the entry this iteration's own target admission resolved.
        unit: yield* scopeUnitPathOfEntry(workspaceRoot, address.entryPath),
      });
    }
    return [...targets.values()];
  }).pipe(
    withInstructionReadCells,
    Effect.mapError((cause) =>
      cause instanceof InstructionMaintenanceFailed
        ? cause
        : new InstructionMaintenanceFailed({
            category: "conflict",
            detail: "Instruction target leaves the selected workspace authority",
            cause,
          }),
    ),
  );

/** The withdrawal of a target's row, when one is recorded. */
const rowWithdrawal = (
  snapshot: InstructionProjectionSnapshot,
  unit: Option.Option<ManagedOutputPath>,
): Option.Option<ManagedOutputRowChange> =>
  Option.map(
    Option.filter(unit, (key) => snapshot.rows.has(key)),
    withdrawRow,
  );

/**
 * The deletion guard's verdict for one owned target. A link is proven by its
 * referent; a copy is deleted only when its bytes are AXM's last write or the
 * current source, or the caller discards modified copies.
 */
const decideTargetRemoval = (
  snapshot: InstructionProjectionSnapshot,
  item: PreparedInstructionTarget,
) =>
  Effect.gen(function* () {
    if (item.observedForm === "symlink" || item.observedForm === "broken-link")
      return { _tag: "delete" } as const;
    const target = yield* readAdmittedFile(
      item.targetFile,
      snapshot.workspaceRoot,
      snapshot.nativeRoots,
    );
    if (
      Option.isNone(target) ||
      (target.value.kind !== "absent" &&
        (target.value.kind !== "file" || Option.isNone(target.value.content)))
    )
      return yield* new InstructionMaintenanceFailed({
        category: "conflict",
        detail: `Cannot verify instruction copy before removal: ${item.targetFile}`,
      });
    return yield* decideOutputDeletion({
      bytes: target.value.content,
      recorded: recordedRow(snapshot.rows, item.unit),
      expectedRender: yield* readFileOption(
        item.sourceFile,
        snapshot.workspaceRoot,
        snapshot.nativeRoots,
      ),
      discardModified: snapshot.discardModified,
    });
  });

interface TargetRemovals {
  readonly removed: ReadonlyArray<string>;
  readonly retained: ReadonlyArray<RetainedInstructionTarget>;
  readonly rowChanges: ReadonlyArray<ManagedOutputRowChange>;
}

/** Remove owned targets through the deletion guard; every target's row is withdrawn. */
const removeGuardedTargets = (
  snapshot: InstructionProjectionSnapshot,
  targets: ReadonlyArray<PreparedInstructionTarget>,
  dryRun: boolean,
) =>
  Effect.gen(function* () {
    const removed: Array<string> = [];
    const retained: Array<RetainedInstructionTarget> = [];
    const rowChanges: Array<ManagedOutputRowChange> = [];
    for (const item of targets) {
      if (!dryRun) yield* assertInstructionWitnesses(snapshot, new Set(item.observedPaths));
      const decision = yield* decideTargetRemoval(snapshot, item);
      if (decision._tag === "delete") {
        if (!dryRun) yield* removeTargetFile(item.targetFile);
        removed.push(item.targetFile);
      } else {
        retained.push({ path: item.targetFile, reason: decision.reason });
      }
      rowChanges.push(...Option.toArray(rowWithdrawal(snapshot, item.unit)));
    }
    return { removed, retained, rowChanges } satisfies TargetRemovals;
  });

/**
 * Remove every target AXM owns — the current plan's owned aliases and all
 * stale residue — refusing the whole operation if any planned target is
 * unowned. A copy whose bytes AXM cannot show are its own is retained and
 * reported. With `dryRun` nothing is touched and the same outcome is returned.
 */
export const removeManagedInstructionTargets = (args: {
  readonly snapshot: InstructionProjectionSnapshot;
  readonly dryRun: boolean;
}) =>
  Effect.gen(function* () {
    const blockers = unownedInstructionTargets(args.snapshot, "remove");
    if (blockers.length > 0) {
      return yield* unownedTargetsFailure(blockers, "remove");
    }
    const targets = yield* preparePhysicalInstructionTargets(
      args.snapshot,
      plannedInstructionChanges(args.snapshot, "remove").flatMap((change) =>
        change.kind === "owned-alias" || change.kind === "stale" ? [change.item] : [],
      ),
      "remove",
    );
    if (!args.dryRun) yield* assertInstructionWitnesses(args.snapshot);
    const removals = yield* removeGuardedTargets(args.snapshot, targets, args.dryRun);
    return {
      ...removals,
      rowChanges: [...removals.rowChanges, ...args.snapshot.orphanRows.map(withdrawRow)],
    } satisfies TargetRemovals;
  });

/** Write one target already selected by plannedInstructionChanges; returns its row edit. */
const writeOneTarget = (args: {
  readonly snapshot: InstructionProjectionSnapshot;
  readonly item: PreparedInstructionTarget;
  readonly sourceContent: string;
}) =>
  Effect.gen(function* () {
    const { item } = args;
    if (item.mechanism === "symlink") {
      yield* createSymlink({ target: item.sourceFile, link: item.targetFile });
      return rowWithdrawal(args.snapshot, item.unit);
    }
    if (Option.isNone(item.unit))
      return yield* new InstructionMaintenanceFailed({
        category: "conflict",
        detail: `Instruction copy cannot be recorded outside its scope root: ${item.targetFile}`,
      });
    if (item.observedForm === "symlink" || item.observedForm === "broken-link")
      yield* removeTargetFile(item.targetFile, false);
    yield* writeFile(item.targetFile, args.sourceContent);
    return Option.some<ManagedOutputRowChange>({
      kind: INSTRUCTIONS_KIND,
      path: item.unit.value,
      row: {
        gen: yield* copyGeneration(
          item.unit.value,
          args.snapshot.status.sourceFileName,
          args.sourceContent,
          item.targetFile,
        ),
        output: yield* managedOutputDigest(args.sourceContent),
      },
    });
  });

/** Render the alias region as `patterns`, refusing when the render would break the file's fences. */
const renderGitignore = (filePath: string, raw: string, patterns: ReadonlyArray<string>) =>
  Option.match(reconcileGitignorePatterns(raw, patterns), {
    onNone: () => Effect.fail(unsafeGitignoreRegionFailure(filePath)),
    onSome: (updated) => Effect.succeed(updated),
  });

/** The `.gitignore` as written, so its row can record the region AXM left there. */
interface WrittenGitignore {
  readonly path: string;
  readonly raw: string;
}

const writeGitignoreRegion = (args: {
  readonly workspaceRoot: string;
  readonly patterns: ReadonlyArray<string>;
  readonly eligiblePatterns?: ReadonlySet<string>;
  readonly dryRun?: boolean;
}) =>
  Effect.gen(function* () {
    if (!(yield* isGitManaged(args.workspaceRoot))) return Option.none<WrittenGitignore>();
    const lexical = yield* instructionGitignorePath(args.workspaceRoot);
    const address = yield* instructionContentAddress(args.workspaceRoot, lexical);
    const filePath = address.referentPath ?? address.entryPath;
    const authority = yield* NativeWriteAuthority;
    const run = Effect.gen(function* () {
      let current = yield* readFileOption(filePath, args.workspaceRoot);
      let raw = Option.getOrElse(current, () => "");
      const region = gitignoreRegion(raw);
      if (Option.isNone(region)) return yield* unsafeGitignoreRegionFailure(filePath);
      const previous =
        region.value.state === "complete"
          ? region.value.body.split(/\r?\n/).filter((line) => line.length > 0)
          : [];
      const removed = previous.filter((pattern) => !args.patterns.includes(pattern));
      const added = args.patterns.filter((pattern) => !previous.includes(pattern));
      const unit = (pattern: string) => JSON.stringify(["instruction-ignore-pattern", pattern]);
      const target = (pattern: string) => ({
        path: filePath,
        aliases: [lexical],
        unit: unit(pattern),
      });
      let patterns = previous.filter((pattern) => args.patterns.includes(pattern));
      const written = () => Option.some<WrittenGitignore>({ path: filePath, raw });
      const publish = (next: string, pattern: string, eligible: boolean) =>
        Effect.gen(function* () {
          if (eligible && !isStructuralInsertion(raw, next))
            return yield* new InstructionMaintenanceFailed({
              category: "conflict",
              detail: `Instruction ignore insertion cannot preserve the authored container: ${lexical}`,
            });
          if (!args.dryRun) {
            const capture = yield* authority
              .captureInsertion({ ...target(pattern), beforeRaw: current, eligible })
              .pipe(Effect.mapError(insertionFailure));
            const createdDirectories = yield* authority
              .createParentDirectories(filePath)
              .pipe(Effect.mapError(insertionFailure));
            yield* Effect.uninterruptible(
              writeFile(filePath, next).pipe(
                Effect.andThen(
                  authority
                    .recordInsertion({ capture, afterRaw: next, createdDirectories })
                    .pipe(Effect.mapError(insertionFailure)),
                ),
              ),
            );
          }
          raw = next;
          current = Option.some(next);
        });
      // One forget of every removed unit, after the branch's publish or
      // retirement and before any added pattern is captured.
      const forgetRemoved = authority
        .forgetInsertions({ path: filePath, aliases: [lexical], units: removed.map(unit) })
        .pipe(Effect.mapError(insertionFailure));
      // Replacing routing intent updates the existing region in place. Removing
      // it first would relocate the replacement past authored suffix bytes, and
      // an intervening removal does not establish a new exact-insertion premise.
      const replaced = removed[0];
      if (replaced !== undefined && added.length > 0) {
        const next = yield* renderGitignore(filePath, raw, args.patterns);
        if (next !== raw) yield* publish(next, replaced, false);
        if (!args.dryRun) yield* forgetRemoved;
        return written();
      }
      const first = removed[0];
      if (first !== undefined) {
        const standard = yield* renderGitignore(filePath, raw, patterns);
        // A dry run only resolves; it never retires or forgets.
        const withdrawal = args.dryRun
          ? {
              resolution: yield* authority
                .resolveInsertions({
                  path: filePath,
                  aliases: [lexical],
                  units: removed.map(unit),
                  raw,
                })
                .pipe(Effect.mapError(insertionFailure)),
              retired: false,
            }
          : yield* authority
              .withdrawInsertions({
                path: filePath,
                aliases: [lexical],
                units: removed.map(unit),
                raw,
                retire: {
                  unit: unit(first),
                  empty: patterns.length === 0,
                  renderedEmpty: standard.length === 0,
                },
              })
              .pipe(Effect.mapError(insertionFailure));
        const inverse = withdrawal.resolution;
        if (withdrawal.retired) {
          raw = "";
          current = Option.none();
        } else {
          const next =
            Option.isSome(inverse) && inverse.value.kind === "restore-text"
              ? inverse.value.text
              : standard;
          if (next !== raw) yield* publish(next, first, false);
        }
        if (!args.dryRun) yield* forgetRemoved;
      }
      for (const pattern of added) {
        patterns = [...patterns, pattern].sort();
        yield* publish(
          yield* renderGitignore(filePath, raw, patterns),
          pattern,
          args.eligiblePatterns?.has(pattern) === true,
        );
      }
      if (removed.length === 0 && added.length === 0) {
        const next = yield* renderGitignore(filePath, raw, args.patterns);
        if (next !== raw && !args.dryRun) {
          yield* writeFile(filePath, next);
          raw = next;
        }
      }
      return written();
    });
    return yield* args.dryRun
      ? run
      : authority.withExclusiveWrite(filePath, run).pipe(Effect.mapError(insertionFailure));
  });

/**
 * Whether `observed` found a complete alias region in the working tree of
 * `workspaceRoot`, its strict admission selecting the referent its early read
 * admitted.
 */
const observedCompleteGitignoreRegion = (
  observed: Pick<InstructionProjectionSnapshot, "gitignoreAdmission"> | undefined,
  workspaceRoot: string,
): boolean => {
  const admission = observed?.gitignoreAdmission;
  return (
    admission !== undefined &&
    admission.view === "working-tree" &&
    admission.workspaceRoot === workspaceRoot &&
    admission.gitManaged &&
    admission.regionState === "complete" &&
    Result.isSuccess(admission.strict) &&
    Option.isSome(admission.earlyReferent) &&
    admission.earlyReferent.value === admission.strict.success
  );
};

/**
 * Withdraw the managed instruction ignore entries, honoring dry runs. Native read and write
 * failures propagate.
 */
export const removeInstructionsGitignore = (args: {
  readonly workspaceRoot: string;
  readonly rows: InstructionManagedOutputRows;
  readonly dryRun: boolean;
  /**
   * The observation this removal directly follows with no write between,
   * under the same transition lock. When it found a complete region its
   * `.gitignore` facts stand in for the unlocked Git walk, admission and read;
   * the region write still walks, admits and reads under its file lock.
   */
  readonly observed?: Pick<InstructionProjectionSnapshot, "gitignoreAdmission">;
}): Effect.Effect<
  {
    readonly path: Option.Option<string>;
    readonly rowChange: Option.Option<ManagedOutputRowChange>;
  },
  InstructionMaintenanceFailure,
  FileSystem.FileSystem | Path.Path | NativeWriteAuthority
> =>
  Effect.gen(function* () {
    const recorded = Option.fromNullishOr(args.rows.get(GITIGNORE_UNIT));
    const unchanged = {
      path: Option.none<string>(),
      rowChange: Option.isSome(recorded)
        ? Option.some(withdrawRow(GITIGNORE_UNIT))
        : Option.none<ManagedOutputRowChange>(),
    };
    if (args.dryRun || !observedCompleteGitignoreRegion(args.observed, args.workspaceRoot)) {
      if (!(yield* isGitManaged(args.workspaceRoot))) return unchanged;
      const lexical = yield* instructionGitignorePath(args.workspaceRoot);
      const address = yield* instructionContentAddress(args.workspaceRoot, lexical);
      const filePath = address.referentPath ?? address.entryPath;
      const content = yield* readFileOption(filePath, args.workspaceRoot);
      if (Option.isNone(content)) return unchanged;
      const state = managedGitignoreRegionState(content.value);
      if (state === "absent") return unchanged;
      if (args.dryRun && state === "complete") return { ...unchanged, path: Option.some(filePath) };
    }
    const written = yield* writeGitignoreRegion({
      workspaceRoot: args.workspaceRoot,
      patterns: [],
    });
    return {
      path: Option.map(written, ({ path }) => path),
      rowChange: Option.isSome(written)
        ? yield* gitignoreRowChange({
            raw: written.value.raw,
            file: written.value.path,
            patterns: [],
            recorded,
          })
        : unchanged.rowChange,
    };
  });

/**
 * Verify one prepared target's witnesses, then return the source bytes to
 * publish for it: those its own source witness just verified, when that
 * witness admitted the prepared referent and the workspace-root admission a
 * fresh read would make selects the same readable referent; otherwise a fresh
 * read under that admission. A target witness never supplies source bytes.
 */
const verifiedSourceContent = (
  snapshot: InstructionProjectionSnapshot,
  item: PreparedInstructionTarget,
  workspaceRoot: string,
) =>
  Effect.gen(function* () {
    const sourceReads = yield* verifyInstructionWitnesses(
      snapshot,
      new Set(item.observedPaths),
      item.sourcePaths,
    );
    const witnessed = sourceReads.find(
      (read) => read.referentPath === item.sourceFile && Option.isSome(read.content),
    );
    if (witnessed !== undefined) {
      const admitted = yield* assertNativeMutationWithinRoots(
        [workspaceRoot],
        item.sourceFile,
        "content",
        workspaceRoot,
      ).pipe(
        Effect.map((selected) => selected.address),
        Effect.option,
      );
      if (
        Option.isSome(admitted) &&
        admitted.value.kind !== "absent" &&
        admitted.value.kind !== "directory" &&
        admitted.value.referentPath === item.sourceFile
      )
        return witnessed.content;
    }
    return yield* readFileOption(item.sourceFile, workspaceRoot);
  });

/** Rows recording copies whose bytes were just re-observed equal to their source. */
const recordPreparedCopies = (
  snapshot: InstructionProjectionSnapshot,
  records: ReadonlyArray<PreparedInstructionTarget>,
) =>
  Effect.forEach(
    records,
    (item) =>
      Effect.gen(function* () {
        const sourceContent = yield* verifiedSourceContent(snapshot, item, snapshot.workspaceRoot);
        if (Option.isNone(sourceContent) || Option.isNone(item.unit))
          return yield* new InstructionMaintenanceFailed({
            category: "conflict",
            detail: `Instruction input changed after observation: ${item.targetFile}`,
          });
        return {
          kind: INSTRUCTIONS_KIND,
          path: item.unit.value,
          row: {
            gen: yield* copyGeneration(
              item.unit.value,
              snapshot.status.sourceFileName,
              sourceContent.value,
              item.targetFile,
            ),
            output: yield* managedOutputDigest(sourceContent.value),
          },
        } satisfies ManagedOutputRowChange;
      }),
    { concurrency: 1 },
  );

/**
 * Rows for copies AXM has no record of writing whose bytes already equal
 * their source. A caller about to rewrite a canonical file records them first,
 * so the copies stay provably AXM's when the source changes under them.
 */
export const recordIdenticalInstructionCopies = (snapshot: InstructionProjectionSnapshot) =>
  Effect.gen(function* () {
    const records = yield* preparePhysicalInstructionTargets(
      snapshot,
      plannedInstructionChanges(snapshot, "reconcile").flatMap((change) =>
        change.kind === "record" ? [change.item] : [],
      ),
      "record",
    );
    return yield* recordPreparedCopies(snapshot, records);
  });

/** What applying an instruction projection did, and the row edits it produced. */
export interface AppliedInstructionProjection {
  readonly written: ReadonlyArray<string>;
  readonly removed: ReadonlyArray<string>;
  readonly retained: ReadonlyArray<RetainedInstructionTarget>;
  readonly rowChanges: ReadonlyArray<ManagedOutputRowChange>;
}

/**
 * Apply the desired state the snapshot describes. Stale residue is removed
 * first through the deletion guard, then targets are written and identical
 * copies recorded, then the `.gitignore` region is rewritten — an ignore entry
 * is never dropped while the file it covers remains, so a removed alias is not
 * exposed to Git between steps. A differing unrecorded file at a planned
 * target refuses the whole application unless the snapshot replaces it.
 */
export const applyInstructionProjection = (args: {
  readonly workspaceRoot: string;
  readonly config: ResolvedInstructionsConfig;
  readonly snapshot: InstructionProjectionSnapshot;
  readonly dryRun: boolean;
}): Effect.Effect<
  AppliedInstructionProjection,
  InstructionMaintenanceFailure,
  FileSystem.FileSystem | Path.Path | NativeEntryRemoval | NativeWriteAuthority
> =>
  Effect.gen(function* () {
    const { snapshot } = args;
    yield* assertInstructionTargetsSafe(snapshot);
    const changes = plannedInstructionChanges(snapshot, "reconcile");
    const stale = yield* preparePhysicalInstructionTargets(
      snapshot,
      changes.flatMap((change) => (change.kind === "stale" ? [change.item] : [])),
      "remove",
    );
    const targets = yield* preparePhysicalInstructionTargets(
      snapshot,
      changes.flatMap((change) => (change.kind === "target" ? [change.item] : [])),
      "write",
    );
    const records = yield* preparePhysicalInstructionTargets(
      snapshot,
      changes.flatMap((change) => (change.kind === "record" ? [change.item] : [])),
      "record",
    );
    const gitignore = changes.find((change) => change.kind === "gitignore");
    const path = yield* Path.Path;
    const patterns = desiredGitignorePatterns({
      enabled: args.config.gitignoreAliases,
      path,
      workspaceRoot: args.workspaceRoot,
      plan: snapshot.plan,
    });
    const eligibleItems = (yield* Effect.forEach(snapshot.plan.items, (item) =>
      Effect.gen(function* () {
        if (item.action === "skip" || !snapshot.eligibleAgentIds.includes(item.agentId)) return [];
        const entry = yield* resolveNativeEntry(item.targetPath).pipe(
          Effect.mapError(insertionFailure),
        );
        return snapshot.eligibleTargets === undefined ||
          snapshot.eligibleTargets.includes(entry.entryPath)
          ? [item]
          : [];
      }),
    )).flat();
    const eligiblePatterns = new Set(
      desiredGitignorePatterns({
        enabled: args.config.gitignoreAliases,
        path,
        workspaceRoot: args.workspaceRoot,
        plan: { ...snapshot.plan, items: eligibleItems },
      }),
    );
    if (gitignore !== undefined) {
      // The dry run is apply's unlocked fence check: it walks to the Git root,
      // admits and reads the .gitignore and refuses malformed fences before
      // any write, as the readiness check does.
      yield* writeGitignoreRegion({
        workspaceRoot: args.workspaceRoot,
        patterns,
        eligiblePatterns,
        dryRun: true,
      });
    }
    const written = [
      ...targets.map((item) => item.targetFile),
      ...(gitignore?.kind === "gitignore" ? [gitignore.path] : []),
    ];
    if (args.dryRun) {
      const removals = yield* removeGuardedTargets(snapshot, stale, true);
      return { written, removed: removals.removed, retained: removals.retained, rowChanges: [] };
    }
    if (changes.length > 0) {
      // The first target admits its own sources and destination before publishing. With no
      // retirement before it, those same witnesses need no earlier read in the global guard.
      const firstWrite = stale.length === 0 ? targets[0] : undefined;
      const remaining =
        firstWrite &&
        new Set(
          snapshot.witnesses
            .filter((witness) => !firstWrite.observedPaths.includes(witness.path))
            .map((witness) => witness.path),
        );
      yield* assertInstructionWitnesses(snapshot, remaining);
    }
    const removals = yield* removeGuardedTargets(snapshot, stale, false);
    const targetRows = yield* Effect.forEach(
      targets,
      (item) =>
        Effect.gen(function* () {
          const sourceContent = yield* verifiedSourceContent(snapshot, item, args.workspaceRoot);
          if (Option.isNone(sourceContent)) {
            return yield* new InstructionMaintenanceFailed({
              category: "internal",
              detail: `Instruction source disappeared before projection: ${item.sourceFile}`,
            });
          }
          const authority = yield* NativeWriteAuthority;
          const eligible =
            snapshot.eligibleAgentIds.includes(item.agentId) &&
            (snapshot.eligibleTargets === undefined ||
              snapshot.eligibleTargets.includes(item.targetFile));
          const recordDirectories = yield* prepareNativeParentDirectories(authority, {
            path: item.targetFile,
            unit: aliasDirectoryUnit(item.targetFile),
            eligible,
          }).pipe(Effect.mapError(insertionFailure));
          return yield* Effect.uninterruptible(
            writeOneTarget({ snapshot, item, sourceContent: sourceContent.value }).pipe(
              Effect.tap(() => recordDirectories.pipe(Effect.mapError(insertionFailure))),
            ),
          );
        }).pipe(
          Effect.withSpan("Instructions.publishAlias", {
            attributes: {
              "axm.instructions.source": path.relative(args.workspaceRoot, item.sourceFile),
              "axm.instructions.target": path.relative(args.workspaceRoot, item.targetFile),
            },
          }),
        ),
      { concurrency: 1 },
    );
    const recordRows = yield* recordPreparedCopies(snapshot, records);
    let gitignoreRow = Option.none<ManagedOutputRowChange>();
    if (gitignore?.kind === "gitignore") {
      yield* assertInstructionWitnesses(snapshot, new Set([gitignore.path]));
      const writtenIgnore = yield* writeGitignoreRegion({
        workspaceRoot: args.workspaceRoot,
        patterns,
        eligiblePatterns,
      });
      gitignoreRow = Option.isNone(writtenIgnore)
        ? Option.none()
        : yield* gitignoreRowChange({
            raw: writtenIgnore.value.raw,
            file: writtenIgnore.value.path,
            patterns,
            recorded: Option.fromNullishOr(snapshot.rows.get(GITIGNORE_UNIT)),
          });
    }
    return {
      written,
      removed: removals.removed,
      retained: removals.retained,
      rowChanges: [
        ...removals.rowChanges,
        ...targetRows.flatMap(Option.toArray),
        ...recordRows,
        ...Option.toArray(gitignoreRow),
        ...snapshot.orphanRows.map(withdrawRow),
      ],
    };
  });

/** Native outcomes for targets the deletion guard retained. */
const retainedLocations = (
  snapshot: InstructionProjectionSnapshot,
  retained: ReadonlyArray<RetainedInstructionTarget>,
  posture: ManagedOutputOverrideFlags,
): ReadonlyArray<NativeLocationOutcome> =>
  retained.flatMap(({ path, reason }) =>
    snapshot.nativeLocations
      .filter((location) => location.address.path === path || location.aliases.includes(path))
      .map((location): NativeLocationOutcome => {
        const { proof: _proof, ...facts } = location;
        return {
          ...facts,
          ownership: "unowned",
          state: "retained",
          reason: retainedOutputDetail(path, reason, posture),
        };
      }),
  );

export const syncResult = (args: {
  readonly snapshot: InstructionProjectionSnapshot;
  readonly before?: InstructionProjectionSnapshot;
  readonly written: ReadonlyArray<string>;
  readonly removed: ReadonlyArray<string>;
  readonly retained?: ReadonlyArray<RetainedInstructionTarget>;
  readonly rowChanges?: ReadonlyArray<ManagedOutputRowChange>;
  /** The invocation's overrides, so a retention warning names only an offered flag. */
  readonly posture: ManagedOutputOverrideFlags;
}): InstructionsSyncResult => ({
  nativeLocations: combineNativeLocationOutcomes([
    ...instructionChangeLocations(args),
    ...retainedLocations(args.before ?? args.snapshot, args.retained ?? [], args.posture),
  ]),
  snapshot: args.snapshot,
  written: args.written,
  removed: args.removed,
  retained: args.retained ?? [],
  rowChanges: args.rowChanges ?? [],
  skipped: args.snapshot.status.items
    .filter((item) => item.health !== "ok")
    .map((item) => item.targetFile),
});

export interface SyncInstructionsArgs extends ObserveInstructionProjectionArgs {
  readonly dryRun: boolean;
}

/**
 * Observe, apply, and read back. A differing unrecorded file at a planned
 * target refuses the run unless `replaceUnrecorded` is set. The returned
 * `rowChanges` are the caller's to stage inside its accepted-resolution
 * batch. A dry run returns the paths a real run would write and remove,
 * reports the pre-write observation unchanged, and produces no row edits.
 */
export const syncInstructions = (
  args: SyncInstructionsArgs,
): Effect.Effect<
  InstructionsSyncResult,
  InstructionMaintenanceFailure,
  FileSystem.FileSystem | Path.Path | NativeEntryRemoval | NativeWriteAuthority
> =>
  Effect.gen(function* () {
    const snapshot = yield* observeInstructionProjection(args);
    const applied = yield* applyInstructionProjection({
      workspaceRoot: args.workspaceRoot,
      config: args.config,
      snapshot,
      dryRun: args.dryRun,
    });
    const observed = args.dryRun
      ? snapshot
      : yield* observeInstructionProjection({
          ...args,
          rows: withInstructionRowChanges(args.rows, applied.rowChanges),
          symlinkSupported: snapshot.symlinkSupported,
        });
    return syncResult({
      snapshot: observed,
      before: snapshot,
      ...applied,
      posture: yield* ManagedOutputOverrides,
    });
  });
