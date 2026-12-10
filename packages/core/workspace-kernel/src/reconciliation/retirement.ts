import { nativePackageReferences } from "../projection/index.js";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import {
  extensionTypes,
  toExtensionTypePlural,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions";
import {
  runWorkspaceTransaction,
  AcceptedResolutionWriter,
  DesiredStateReader,
  LockfileReader,
  WorkspaceLocation,
  lockfileDisplayPath,
  computeExtensionPathsForLayout,
  extensionPathSourceFromLockEntry,
  computeMaterializedTreeIntegrity,
  acceptedRowReachability,
  validatePathSafety,
  lockEntrySemanticallyEqual,
  sameAcceptedResolution,
  type DesiredStateGraph,
  type ExtensionTarget,
  type LockEntry,
  type TreeIntegrity,
} from "../workspace-state/index.js";
import { protectWorkspacePath } from "../settlement/index.js";

import type { PlannedJobStep } from "../operations/index.js";
import { syncRefused } from "./errors.js";
import type { StepFailureConversionService } from "./step-failure-conversion.js";
import type { SyncStepRequirements } from "./plan.js";
import { isLexicallyWithin } from "@agentxm/host-primitives";

/** A canonical tree digest a retirement verified against one accepted row. */
interface VerifiedRetirementTree {
  readonly type: ExtensionType;
  readonly root: string;
  readonly accepted: LockEntry;
  readonly integrity: TreeIntegrity;
}

/** What one planning call observed of one canonical tree, filled as its rows need it. */
interface ObservedRetirementTree {
  readonly exists: boolean;
  integrity?: TreeIntegrity;
  nativeReferences?: ReadonlyArray<string>;
}

/** The digest a retirement verified for `type`'s accepted row `entry`, when it hashed that tree. */
export type RetiredTreeDigest = (
  type: ExtensionType,
  entry: LockEntry,
) => Omit<VerifiedRetirementTree, "type"> | undefined;

/** A full-graph maintenance closure; never infers intent from accepted records. */
export const collectUnreachableRetirement = (
  adapter: StepFailureConversionService,
  scope?: {
    readonly resultingGraph: DesiredStateGraph;
    readonly subjects: ReadonlyArray<Pick<ExtensionTarget, "type" | "name">>;
  },
  observedGraph?: DesiredStateGraph,
) =>
  Effect.map(
    collectUnreachableRetirementVerifying(adapter, scope, observedGraph),
    ({ step }) => step,
  );

/**
 * Collect the retirement like `collectUnreachableRetirement`, also handing
 * the caller the tree digest it verified for an accepted row it judged, by
 * type and row. The digest belongs to the caller's read phase and never
 * enters the step.
 */
export const collectUnreachableRetirementVerifying = (
  adapter: StepFailureConversionService,
  scope?: {
    readonly resultingGraph: DesiredStateGraph;
    readonly subjects: ReadonlyArray<Pick<ExtensionTarget, "type" | "name">>;
  },
  observedGraph?: DesiredStateGraph,
) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const desiredState = yield* DesiredStateReader;
    const layout = yield* Ref.get(location.layout);
    const locks = yield* LockfileReader;
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const graph = observedGraph ?? scope?.resultingGraph ?? (yield* desiredState.graph());
    const accepted = (yield* Effect.forEach(extensionTypes, (type) =>
      locks
        .entries(type)
        .pipe(
          Effect.map((entries) =>
            Object.entries(entries).map(([key, entry]) => ({ type, key, entry })),
          ),
        ),
    )).flat();
    const scopedMcpEntries =
      scope === undefined
        ? []
        : yield* Effect.forEach(
            scope.subjects.filter((subject) => subject.type === "mcp-server"),
            (subject) =>
              locks
                .acceptedEntry("mcp-server", subject.name)
                .pipe(Effect.map(Option.getOrUndefined)),
          );
    const canonicalPath = ({ type, entry }: (typeof accepted)[number]) =>
      computeExtensionPathsForLayout(
        path.join,
        layout,
        extensionPathSourceFromLockEntry(entry),
        toExtensionTypePlural(type),
        entry.identity.name,
      ).canonicalPath;
    // Retiring a row rests on proving no desired route reaches it. An
    // unresolved Pack withholds that proof only for the rows it could route;
    // those rows, like reached ones, keep their content.
    const unreached = (candidate: DesiredStateGraph, row: (typeof accepted)[number]) =>
      acceptedRowReachability(candidate, row).decision === "not-reached";
    const retainedPaths = new Set(
      accepted.filter((row) => !unreached(graph, row)).map(canonicalPath),
    );
    // Rows that bind one canonical tree observe it once in this planning call.
    // The rows run one after another with nothing written between them; each
    // row still checks its own accepted integrity, and the transition repeats
    // every observation under the lock.
    const observedTrees = new Map<string, ObservedRetirementTree>();
    const judged = yield* Effect.forEach(
      accepted.filter(
        (row) =>
          unreached(graph, row) &&
          (scope === undefined ||
            scope.subjects.some(
              (subject) => subject.type === row.type && subject.name === row.entry.identity.name,
            ) ||
            (row.type === "mcp-server" &&
              scopedMcpEntries.some(
                (scoped) => scoped !== undefined && sameAcceptedResolution(scoped, row.entry),
              ))),
      ),
      (row) =>
        Effect.gen(function* () {
          const canonical = canonicalPath(row);
          yield* validatePathSafety(path, layout.acquiredRoot, canonical);
          const observed =
            observedTrees.get(canonical) ??
            (yield* fs.exists(canonical).pipe(
              Effect.mapError((cause) =>
                syncRefused({
                  category: "internal",
                  detail: `Cannot inspect ${canonical}`,
                  cause,
                }),
              ),
              Effect.map((exists) => {
                const tree: ObservedRetirementTree = { exists };
                observedTrees.set(canonical, tree);
                return tree;
              }),
            ));
          const exists = observed.exists;
          const shared = [...retainedPaths].some(
            (retained) =>
              isLexicallyWithin(path, canonical, retained) ||
              isLexicallyWithin(path, retained, canonical),
          );
          let verified: VerifiedRetirementTree | undefined;
          if (exists && !shared) {
            const integrity =
              observed.integrity ?? (yield* computeMaterializedTreeIntegrity(canonical));
            observed.integrity = integrity;
            if (integrity !== row.entry.treeIntegrity)
              return yield* syncRefused({
                category: "conflict",
                detail: `Cannot retire unverified acquired content at ${canonical}`,
              });
            verified = { type: row.type, root: canonical, accepted: row.entry, integrity };
          }
          let nativeReferences: Array<string> = [];
          if (exists && (row.type === "mcp-server" || row.type === "hook" || row.type === "pack")) {
            const references =
              observed.nativeReferences ??
              (yield* nativePackageReferences({
                workspaceRoot: location.baseDir,
                nativeDirectoryInputs: location.nativeDirectoryInputs,
                scope: location.scope,
                packageRoot: canonical,
              }).pipe(
                Effect.mapError((cause) =>
                  syncRefused({
                    category: "conflict",
                    detail: `Cannot inspect retained native references to ${canonical}`,
                    cause,
                  }),
                ),
              ));
            observed.nativeReferences = references;
            // Each row record holds its own copy of the references.
            nativeReferences = [...references];
          }
          return {
            row: {
              ...row,
              canonical,
              shared,
              exists,
              nativeReferences,
              removeCanonical: exists && !shared && nativeReferences.length === 0,
            },
            verified,
          };
        }),
    );
    const retired = judged.map(({ row }) => row);
    const verifiedTrees = judged.flatMap(({ verified }) =>
      verified === undefined ? [] : [verified],
    );
    const verifiedTree: RetiredTreeDigest = (type, entry) => {
      const found = verifiedTrees.find(
        (candidate) => candidate.type === type && candidate.accepted === entry,
      );
      return found === undefined
        ? undefined
        : { root: found.root, accepted: found.accepted, integrity: found.integrity };
    };
    const none = {
      step: Option.none<PlannedJobStep<SyncStepRequirements | LockfileReader>>(),
      verifiedTree,
    };
    if (retired.length === 0) return none;
    const retainedNative = retired.filter((row) => row.nativeReferences.length > 0);
    const removable = retired.filter((row) => row.nativeReferences.length === 0);
    if (removable.length === 0) return none;
    const retiredPackages = [...new Map(retired.map((row) => [row.canonical, row])).values()];
    const artifact = {
      path: lockfileDisplayPath(location.scope),
      scope: location.scope,
      change: removable.length === 0 ? ("unchanged" as const) : ("updated" as const),
      references: retiredPackages
        .filter((row) => !row.removeCanonical)
        .map((row) => ({
          path: path.relative(location.baseDir, row.canonical),
          state: row.exists ? ("retained" as const) : ("absent" as const),
          reason:
            row.nativeReferences.length > 0
              ? `Retained native registrations reference package code at ${row.nativeReferences.join(", ")}; canonical content and accepted resolution remain.`
              : row.exists
                ? "shared acquired content remains desired"
                : "canonical content is already absent",
        })),
      targets: retiredPackages
        .filter((row) => row.removeCanonical)
        .map((row) => ({
          path: path.relative(location.baseDir, row.canonical),
          change: "removed" as const,
        })),
    };
    const step = Option.some<PlannedJobStep<SyncStepRequirements | LockfileReader>>({
      key: "workspace:unreachable-acquisitions",
      label: "unreachable acquired extensions",
      readiness: "ready",
      artifact,
      run: runWorkspaceTransaction({
        transition: Effect.gen(function* () {
          const current = yield* (yield* DesiredStateReader).graph();
          const currentLocks = yield* LockfileReader;
          if (retired.some((row) => !unreached(current, row))) {
            return yield* syncRefused({
              category: "conflict",
              detail: "Desired reachability changed before retirement",
            });
          }
          const remaining: Array<(typeof retired)[number]> = [];
          for (const row of removable) {
            const accepted = yield* currentLocks.entry(row.type, row.key);
            // An earlier step of this run may have settled the row already
            // (materializing authored content withdraws the resolution it
            // supersedes); the retired state then already holds.
            if (Option.isNone(accepted)) continue;
            if (!lockEntrySemanticallyEqual(accepted.value, row.entry))
              return yield* syncRefused({
                category: "conflict",
                detail: `Accepted ${row.type} ${row.key} changed before retirement`,
              });
            remaining.push(row);
          }
          const packages = [...new Map(remaining.map((row) => [row.canonical, row])).values()];
          for (const row of packages) {
            if (row.removeCanonical) {
              if (row.type === "mcp-server" || row.type === "hook" || row.type === "pack") {
                const references = yield* nativePackageReferences({
                  workspaceRoot: location.baseDir,
                  nativeDirectoryInputs: location.nativeDirectoryInputs,
                  scope: location.scope,
                  packageRoot: row.canonical,
                });
                if (references.length > 0)
                  return yield* syncRefused({
                    category: "conflict",
                    detail: `Native registrations began referencing ${row.canonical} before retirement`,
                  });
              }
              const integrity = yield* computeMaterializedTreeIntegrity(row.canonical);
              if (integrity !== row.entry.treeIntegrity)
                return yield* syncRefused({
                  category: "conflict",
                  detail: `Acquired content changed before retirement: ${row.canonical}`,
                });
              yield* protectWorkspacePath(row.canonical);
              yield* fs.remove(row.canonical, { recursive: true }).pipe(
                Effect.mapError((cause) =>
                  syncRefused({
                    category: "internal",
                    detail: `Could not retire ${row.canonical}`,
                    cause,
                  }),
                ),
              );
            }
          }
          if (remaining.length > 0)
            yield* (yield* AcceptedResolutionWriter).removeAcceptedEntries(remaining);
        }),
        validate: () =>
          Effect.gen(function* () {
            const liveFs = yield* FileSystem.FileSystem;
            const currentLocks = yield* LockfileReader;
            for (const row of removable) {
              if (Option.isSome(yield* currentLocks.entry(row.type, row.key)))
                return yield* syncRefused({
                  category: "conflict",
                  detail: `Accepted ${row.type} ${row.key} remains after retirement`,
                });
              if (
                row.removeCanonical &&
                (yield* liveFs.exists(row.canonical).pipe(
                  Effect.mapError((cause) =>
                    syncRefused({
                      category: "internal",
                      detail: `Cannot verify retirement at ${row.canonical}`,
                      cause,
                    }),
                  ),
                ))
              )
                return yield* syncRefused({
                  category: "conflict",
                  detail: `Acquired content remains after retirement: ${row.canonical}`,
                });
            }
          }),
      }).pipe(
        Effect.mapError(adapter.toStepFailure),
        Effect.as({
          result: "success" as const,
          message: `Retired ${removable.length} unreachable accepted extensions${retainedNative.length === 0 ? "" : `; retained ${retainedNative.length} packages referenced by native registrations`}`,
          ...(removable.length === 0 ? { disposition: "unchanged" as const } : {}),
          artifact,
        }),
      ),
    });
    return { step, verifiedTree };
  });
