import { CurrentWorkspaceReadPhase } from "@agentxm/workspace-kernel/workspace-state/testing";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import {
  UNCONSTRAINED_DESIRED_NODE,
  type KnowledgeLockEntry,
  AcceptedResolutionWriter,
  DesiredStateReader,
  DesiredStateWriter,
  LockfileReader,
  SettingsReader,
  SettingsWriter,
  WorkspaceLocation,
  WorkspaceRecords,
  type AcceptedResolutionWriterService,
  type ProjectionUnitPath,
  type RecordedProjectionRow,
} from "@agentxm/workspace-kernel/workspace-state";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { canonicalMaterializationPaths } from "@agentxm/workspace-kernel/acquisition";
import {
  treeIntegrityOfSync,
  MockWorkspaceTransactionScope,
  WorkspaceReadTest,
  type WorkspaceReadTestFacts,
  describeTestFailure,
  extensionName,
  handle,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import * as Deferred from "effect/Deferred";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import { WorkspaceFileWriteLocksLive } from "@agentxm/workspace-kernel/settlement/live";
import * as Option from "effect/Option";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";
import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import {
  KnowledgeManager,
  type KnowledgeManagerService,
} from "@agentxm/workspace-kernel/materialization";
import {
  SourceHostProviders,
  SourceNotResolvable,
  createGitSourceHostProvider,
} from "@agentxm/workspace-kernel/sources";
import { FootprintRecorderTest } from "@agentxm/workspace-kernel/planning/testing";
import { StepFailure } from "@agentxm/workspace-kernel/operations";
import {
  buildInstallOperation,
  kernelFailureToStepFailure,
} from "@agentxm/workspace-kernel/reconciliation";
import type {
  KnowledgeExtensionRef,
  LocalKnowledgeRef,
} from "@agentxm/extension-model/unstable/extensions/refs/knowledge";
import { decodeRelativePathSync } from "@agentxm/extension-model/unstable/path-types";
import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";
import {
  CodingAgentRepositoryLive,
  NativeWriteAuthorityLive,
} from "@agentxm/workspace-kernel/projection/live";
import { KnowledgeManagerLive } from "./manager.js";
import { WorkspaceCatalogLive } from "@agentxm/workspace-kernel/sources/live";

const writeKnowledgePackage = (root: string, name: string, includeType: boolean) => {
  mkdirSync(nodePath.join(root, "src"), { recursive: true });
  writeFileSync(
    nodePath.join(root, "knowledge.json"),
    JSON.stringify(
      {
        owner: "@acme",
        type: "knowledge",
        name,
        version: "1.0.0",
        format: { name: "okf", version: "0.2" },
        bundleRoot: "src",
      },
      null,
      2,
    ),
  );
  writeFileSync(
    nodePath.join(root, "src", "index.md"),
    '---\nokf_version: "0.2"\n---\n# Knowledge\n',
  );
  writeFileSync(
    nodePath.join(root, "src", "concept.md"),
    `${includeType ? "---\ntype: concept\n---\n" : ""}# A useful concept\n`,
  );
};

const localRef = (name: string, root: string): LocalKnowledgeRef => ({
  type: "knowledge",
  refType: "local",
  owner: handle("@acme"),
  name: extensionName(name),
  source: { type: "local", path: root },
  sourcePath: nodePath.basename(root),
  location: pathToFileURL(root).href,
  knowledge: { name: decodeExtensionNameSync(name) },
});

/** Desired-state and lock overrides for a locally sourced `handbook` bundle. */
const desiredHandbookReadFacts = (
  workspaceRoot: string,
): Omit<WorkspaceReadTestFacts, "baseDir" | "runtimeDir"> => ({
  settings: { knowledge: { handbook: { source: "./source", enabled: true } } },
  acceptedResolutions: Effect.sync(() => ({
    lockfileVersion: 1 as const,
    skills: {},
    knowledge: {
      handbook: {
        source: { type: "path" as const, path: decodeRelativePathSync("source") },
        identity: { owner: handle("@acme"), name: extensionName("handbook") },
        resolved: { tree: treeIntegrityOfSync(nodePath.join(workspaceRoot, "source")) },
        treeIntegrity: treeIntegrityOfSync(nodePath.join(workspaceRoot, "source")),
      },
    },
  })),
  graph: {
    packMembership: [],
    nodes: [
      {
        type: "knowledge",
        name: "handbook",
        identity: { authority: "path", locator: "./source" },
        source: "./source",
        enabled: true,
        constraint: UNCONSTRAINED_DESIRED_NODE,
        origins: [{ type: "settings", source: "./source", enabled: true }],
      },
    ],
    mcpSourceClosures: [],
    problems: [],
  },
});

/**
 * A direct Knowledge install is the shared install recipe over the production
 * manager: the same closure the lifecycle command runs, so the settings and
 * accepted-resolution writes the manager causes are the recipe's.
 */
const installKnowledge = (ref: KnowledgeExtensionRef) =>
  Effect.gen(function* () {
    const manager = yield* KnowledgeManager;
    const step = buildInstallOperation(manager, {
      ref,
      declaration: { name: ref.knowledge.name, versionRange: Option.none() },
      toStepFailure: kernelFailureToStepFailure,
    });
    if (step.readiness === "error") {
      return yield* new StepFailure({ category: "internal", detail: step.errorMessage });
    }
    return yield* step.run;
  });

const managerLayer = (
  workspaceRoot: string,
  options: {
    readonly read?: Omit<WorkspaceReadTestFacts, "baseDir" | "runtimeDir">;
    readonly acceptedResolutionWriter?: Partial<AcceptedResolutionWriterService>;
    /** Replaces the native filesystem every service in the layer uses. */
    readonly fileSystem?: (native: FileSystem.FileSystem) => FileSystem.FileSystem;
    /** Source providers built over the layer's filesystem, in place of the unused stub. */
    readonly sources?: Layer.Layer<SourceHostProviders, never, FileSystem.FileSystem | Path.Path>;
  } = {},
) => {
  const axmDir = nodePath.join(workspaceRoot, ".axm");
  const wrapFileSystem = options.fileSystem;
  const platform =
    wrapFileSystem === undefined
      ? NativePlatformTest
      : Layer.provideMerge(
          Layer.effect(
            FileSystem.FileSystem,
            Effect.gen(function* () {
              return wrapFileSystem(yield* FileSystem.FileSystem);
            }),
          ),
          NativePlatformTest,
        );
  return KnowledgeManagerLive.pipe(
    Layer.provideMerge(WorkspaceCatalogLive),
    Layer.provideMerge(CodingAgentRepositoryLive),
    Layer.provideMerge(NativeWriteAuthorityLive),
    Layer.provideMerge(
      Layer.mergeAll(
        WorkspaceReadTest({
          baseDir: workspaceRoot,
          runtimeDir: axmDir,
          ...options.read,
          settings: { instructionFiles: {}, ...options.read?.settings },
        }),
        Layer.mock(SettingsWriter, { setEntry: () => Effect.void }),
        Layer.mock(DesiredStateWriter, {
          declare: () => Effect.void,
          undeclare: () => Effect.void,
        }),
        Layer.mock(AcceptedResolutionWriter, {
          setAccepted: () => Effect.void,
          removeAccepted: () => Effect.void,
          withBatch: (effect) => effect,
          projectionRows: () =>
            Effect.succeed(new Map<ProjectionUnitPath, RecordedProjectionRow>()),
          stageProjections: () => Effect.void,
          ...options.acceptedResolutionWriter,
        }),
        FootprintRecorderTest,
      ),
    ),
    Layer.provideMerge(MockWorkspaceTransactionScope(axmDir)),
    Layer.provide(
      options.sources ??
        Layer.succeed(SourceHostProviders, {
          resolveNamedRegistry: () => Effect.die("not used"),
          find: () => Effect.succeed([]),
          fetch: () =>
            Effect.fail(new SourceNotResolvable({ category: "validation", detail: "not used" })),
          acquireForTransition: () =>
            Effect.fail(new SourceNotResolvable({ category: "validation", detail: "not used" })),
          cloneUrl: () => Option.none(),
          origin: () => "test",
        }),
    ),
    Layer.provideMerge(WorkspaceFileWriteLocksLive),
    Layer.provideMerge(Layer.provideMerge(RegistryTransportTest(FetchHttpClient.layer), platform)),
  );
};

describe("KnowledgeManager", () => {
  for (const foreignChange of [false, true])
    it.effect(
      foreignChange
        ? "preserves a foreign canonical edit when interrupted rollback collides"
        : "restores the previous canonical bundle when installation is interrupted",
      () =>
        Effect.gen(function* () {
          const workspaceRoot = mkdtempSync(
            nodePath.join(realpathSync(tmpdir()), "axm-knowledge-manager-"),
          );
          try {
            const sourceRoot = nodePath.join(workspaceRoot, "source");
            writeKnowledgePackage(sourceRoot, "handbook", true);
            writeFileSync(
              nodePath.join(sourceRoot, "src", "concept.md"),
              "---\ntype: concept\n---\n# Replacement concept\n",
            );

            const canonicalRoot = nodePath.join(
              workspaceRoot,
              "agent_extensions",
              "_local",
              "project",
              "source",
            );
            writeKnowledgePackage(canonicalRoot, "handbook", true);
            const canonicalConcept = nodePath.join(canonicalRoot, "src", "concept.md");
            writeFileSync(canonicalConcept, "---\ntype: concept\n---\n# Original concept\n");

            // The accepted-resolution write follows the canonical replacement in
            // the recipe's transaction; blocking there interrupts the install
            // with the replacement already on disk.
            const staged = yield* Deferred.make<void>();
            const layer = managerLayer(workspaceRoot, {
              read: {
                ...desiredHandbookReadFacts(workspaceRoot),
                acceptedResolutions: Effect.succeed({
                  lockfileVersion: 1,
                  skills: {},
                  knowledge: {
                    handbook: {
                      source: { type: "path", path: decodeRelativePathSync("source") },
                      identity: { owner: handle("@acme"), name: extensionName("handbook") },
                      resolved: { tree: treeIntegrityOfSync(canonicalRoot) },
                      treeIntegrity: treeIntegrityOfSync(canonicalRoot),
                    },
                  },
                }),
              },
              acceptedResolutionWriter: {
                setAccepted: () =>
                  Deferred.succeed(staged, undefined).pipe(Effect.andThen(Effect.never)),
              },
            });
            const fiber = yield* installKnowledge(localRef("handbook", sourceRoot)).pipe(
              Effect.provide(layer),
              Effect.forkChild,
            );

            yield* Deferred.await(staged).pipe(Effect.raceFirst(Fiber.join(fiber)));
            expect(readFileSync(canonicalConcept, "utf8")).toContain("# Replacement concept");

            if (foreignChange)
              writeFileSync(
                canonicalConcept,
                "---\ntype: concept\n---\n# Foreign concurrent edit\n",
              );
            yield* Fiber.interrupt(fiber);
            expect(readFileSync(canonicalConcept, "utf8")).toContain(
              foreignChange ? "# Foreign concurrent edit" : "# Original concept",
            );
          } finally {
            rmSync(workspaceRoot, { recursive: true, force: true });
          }
        }),
    );

  it.effect("refuses prepared Knowledge whose staged copy changed before publication", () =>
    Effect.gen(function* () {
      const workspaceRoot = mkdtempSync(
        nodePath.join(realpathSync(tmpdir()), "axm-knowledge-manager-"),
      );
      try {
        const sourceRoot = nodePath.join(workspaceRoot, "source");
        writeKnowledgePackage(sourceRoot, "handbook", true);
        const canonicalPath = nodePath.join(
          workspaceRoot,
          "agent_extensions",
          "_local",
          "project",
          "source",
        );
        writeKnowledgePackage(canonicalPath, "handbook", true);
        const priorConcept = "---\ntype: concept\n---\n# Prior concept\n";
        writeFileSync(nodePath.join(canonicalPath, "src", "concept.md"), priorConcept);
        const { stagingPath } = canonicalMaterializationPaths(canonicalPath);
        const preparedRoots: Array<string> = [];
        let changed = false;

        const error = yield* Effect.gen(function* () {
          const manager = yield* KnowledgeManager;
          yield* manager.materializeInstall({ ref: localRef("handbook", sourceRoot) });
        }).pipe(
          Effect.provide(
            managerLayer(workspaceRoot, {
              // Preparation stages the package under a scoped temporary
              // directory; publication starts by creating canonical staging.
              // A foreign edit lands on the prepared copy in between.
              fileSystem: (native) =>
                FileSystem.make({
                  ...native,
                  makeTempDirectoryScoped: (options) =>
                    native.makeTempDirectoryScoped(options).pipe(
                      Effect.tap((directory) =>
                        Effect.sync(() => {
                          if (options?.prefix === "axm-knowledge-package-")
                            preparedRoots.push(nodePath.join(directory, "staged"));
                        }),
                      ),
                    ),
                  makeDirectory: (target, options) =>
                    Effect.sync(() => {
                      const preparedRoot = preparedRoots[0];
                      if (target !== stagingPath || changed || preparedRoot === undefined) return;
                      changed = true;
                      writeFileSync(
                        nodePath.join(preparedRoot, "src", "concept.md"),
                        "---\ntype: concept\n---\n# Changed after preparation\n",
                      );
                    }).pipe(Effect.andThen(native.makeDirectory(target, options))),
                }),
            }),
          ),
          Effect.flip,
        );

        expect(changed).toBe(true);
        expect(error).toMatchObject({
          _tag: "KnowledgeDefinitionInvalid",
          detail: "Prepared Knowledge package changed before publication",
        });
        // The refusal precedes the swap: canonical keeps its prior content.
        expect(readFileSync(nodePath.join(canonicalPath, "src", "concept.md"), "utf8")).toBe(
          priorConcept,
        );
        expect(existsSync(stagingPath)).toBe(false);
      } finally {
        rmSync(workspaceRoot, { recursive: true, force: true });
      }
    }),
  );

  it.effect("rejects an invalid concept and removes the partial isolated copy", () =>
    Effect.gen(function* () {
      const workspaceRoot = mkdtempSync(
        nodePath.join(realpathSync(tmpdir()), "axm-knowledge-manager-"),
      );
      try {
        const sourceRoot = nodePath.join(workspaceRoot, "source");
        writeKnowledgePackage(sourceRoot, "invalid-handbook", false);

        const error = yield* Effect.gen(function* () {
          const manager = yield* KnowledgeManager;
          yield* manager.materializeInstall({ ref: localRef("invalid-handbook", sourceRoot) });
        }).pipe(Effect.provide(managerLayer(workspaceRoot)), Effect.flip);

        expect(describeTestFailure(error)).toContain(
          "requires a YAML frontmatter block with a non-empty type",
        );
        expect(
          existsSync(
            nodePath.join(workspaceRoot, "agent_extensions", "_local", "project", "source"),
          ),
        ).toBe(false);
      } finally {
        rmSync(workspaceRoot, { recursive: true, force: true });
      }
    }),
  );

  describe("discovery selection", () => {
    /** Acquired path bundles whose canonical copies match their accepted trees. */
    const acquiredBundles = (
      workspaceRoot: string,
      bundles: ReadonlyArray<{ readonly name: string; readonly enabled: boolean }>,
    ) => {
      const canonicalRootOf = (name: string) =>
        nodePath.join(workspaceRoot, "agent_extensions", "_local", "project", "sources", name);
      const locked: Record<string, KnowledgeLockEntry> = {};
      for (const { name } of bundles) {
        const canonical = canonicalRootOf(name);
        writeKnowledgePackage(canonical, name, true);
        locked[name] = {
          source: { type: "path", path: decodeRelativePathSync(`sources/${name}`) },
          identity: { owner: handle("@acme"), name: extensionName(name) },
          resolved: { tree: treeIntegrityOfSync(canonical) },
          treeIntegrity: treeIntegrityOfSync(canonical),
        };
      }
      const read: Omit<WorkspaceReadTestFacts, "baseDir" | "runtimeDir"> = {
        settings: {
          knowledge: Object.fromEntries(
            bundles.map(({ name, enabled }) => [name, { source: `./sources/${name}`, enabled }]),
          ),
        },
        lockfile: { lockfileVersion: 1, skills: {}, knowledge: locked },
        graph: {
          packMembership: [],
          nodes: bundles.map(({ name, enabled }) => ({
            type: "knowledge" as const,
            name,
            identity: { authority: "path", locator: `./sources/${name}` },
            source: `./sources/${name}`,
            enabled,
            constraint: UNCONSTRAINED_DESIRED_NODE,
            origins: [{ type: "settings" as const, source: `./sources/${name}`, enabled }],
          })),
          mcpSourceClosures: [],
          problems: [],
        },
      };
      return { canonicalRootOf, read };
    };

    describe("sync", () => {
      const deepFrozen = <A>(value: A): A => {
        if (typeof value === "object" && value !== null) {
          for (const child of Object.values(value)) deepFrozen(child);
          Object.freeze(value);
        }
        return value;
      };

      /**
       * Run `run` against the manager with no read phase active unless `run`
       * opens one. The desired graph is deeply frozen, as live readers return it.
       */
      const runSync = <A, E, R>(
        workspaceRoot: string,
        read: Omit<WorkspaceReadTestFacts, "baseDir" | "runtimeDir">,
        run: (manager: KnowledgeManagerService) => Effect.Effect<A, E, R>,
      ) =>
        Effect.gen(function* () {
          const manager = yield* KnowledgeManager;
          return yield* run(manager);
        }).pipe(
          Effect.result,
          Effect.provide(
            managerLayer(workspaceRoot, {
              read: read.graph === undefined ? read : { ...read, graph: deepFrozen(read.graph) },
            }),
          ),
        );

      /**
       * Turn an acquired bundle into one the sync restores from its lock: its
       * canonical copy is gone and its locked path source holds the same tree.
       */
      const makeRestorable = (workspaceRoot: string, canonicalRoot: string, name: string) => {
        writeKnowledgePackage(nodePath.join(workspaceRoot, "sources", name), name, true);
        rmSync(canonicalRoot, { recursive: true, force: true });
      };

      const withWorkspace = <A, E, R>(body: (workspaceRoot: string) => Effect.Effect<A, E, R>) =>
        Effect.gen(function* () {
          const workspaceRoot = mkdtempSync(
            nodePath.join(realpathSync(tmpdir()), "axm-knowledge-manager-"),
          );
          try {
            return yield* body(workspaceRoot);
          } finally {
            rmSync(workspaceRoot, { recursive: true, force: true });
          }
        });

      it.effect("restores a missing locked bundle and routes it beside a usable one", () =>
        withWorkspace((workspaceRoot) =>
          Effect.gen(function* () {
            const { canonicalRootOf, read } = acquiredBundles(workspaceRoot, [
              { name: "handbook", enabled: true },
              { name: "playbook", enabled: true },
            ]);
            makeRestorable(workspaceRoot, canonicalRootOf("playbook"), "playbook");
            const outcome = yield* runSync(workspaceRoot, read, (manager) =>
              manager.sync({ dryRun: false }),
            );

            expect(outcome).toMatchObject({ _tag: "Success", success: { changed: true } });
            // The restored bundle is routed only once its package is published.
            const instructions = readFileSync(nodePath.join(workspaceRoot, "AGENTS.md"), "utf8");
            expect(instructions).toContain("[handbook]");
            expect(instructions).toContain("[playbook]");
          }),
        ),
      );

      it.effect("refuses an instruction target that links outside the workspace", () =>
        withWorkspace((workspaceRoot) =>
          Effect.gen(function* () {
            const { read } = acquiredBundles(workspaceRoot, [{ name: "handbook", enabled: true }]);
            const outside = mkdtempSync(nodePath.join(realpathSync(tmpdir()), "axm-outside-"));
            try {
              writeFileSync(nodePath.join(outside, "AGENTS.md"), "# Elsewhere\n");
              symlinkSync(
                nodePath.join(outside, "AGENTS.md"),
                nodePath.join(workspaceRoot, "AGENTS.md"),
              );
              const outcome = yield* runSync(workspaceRoot, read, (manager) =>
                manager.sync({ dryRun: false }),
              );

              expect(outcome).toMatchObject({
                _tag: "Failure",
                failure: {
                  _tag: "KnowledgeDefinitionInvalid",
                  detail: "Knowledge instruction source is not writable: AGENTS.md",
                },
              });
              expect(readFileSync(nodePath.join(outside, "AGENTS.md"), "utf8")).toBe(
                "# Elsewhere\n",
              );
            } finally {
              rmSync(outside, { recursive: true, force: true });
            }
          }),
        ),
      );

      it.effect("observes again a bundle whose accepted row the selection reads differently", () =>
        withWorkspace((workspaceRoot) =>
          Effect.gen(function* () {
            const { canonicalRootOf, read } = acquiredBundles(workspaceRoot, [
              { name: "handbook", enabled: true },
            ]);
            const accepted = read.lockfile?.knowledge?.["handbook"];
            if (accepted === undefined) return yield* Effect.die("fixture has a lock row");
            // The phase's accepted row names a tree the canonical copy is not.
            const phaseLockfile = {
              lockfileVersion: 1 as const,
              skills: {},
              knowledge: {
                handbook: {
                  ...accepted,
                  treeIntegrity: treeIntegrityOfSync(
                    nodePath.join(canonicalRootOf("handbook"), "src"),
                  ),
                },
              },
            };
            const outcome = yield* runSync(workspaceRoot, read, (manager) =>
              Effect.gen(function* () {
                const locks = yield* LockfileReader.pipe(
                  Effect.provide(
                    WorkspaceReadTest({ baseDir: workspaceRoot, lockfile: phaseLockfile }),
                  ),
                );
                const phase = {
                  location: yield* WorkspaceLocation,
                  observations: false,
                  readModel: Effect.die("This observation reads no inventory"),
                  stateLoaders: () => Effect.die("The read phase fixture loads no state"),
                  fileSystem: yield* FileSystem.FileSystem,
                  readers: {
                    desired: yield* DesiredStateReader,
                    settings: yield* SettingsReader,
                    locks,
                  },
                  records: yield* WorkspaceRecords,
                  sourceFileSystem: yield* FileSystem.FileSystem,
                  retireProviderReads: Effect.void,
                  path: yield* Path.Path,
                  onRetire: () => undefined,
                  isActive: () => true,
                  endedBy: () => undefined,
                  close: () => undefined,
                };
                return yield* manager
                  .sync({ dryRun: true })
                  .pipe(Effect.provideService(CurrentWorkspaceReadPhase, phase));
              }),
            );

            // The restore loop's observation against the live row does not
            // stand in for the selection's against its own.
            expect(outcome).toMatchObject({
              _tag: "Success",
              success: {
                warnings: [expect.stringContaining("handbook")],
              },
            });
          }),
        ),
      );
    });
  });

  it.effect(
    "fails closed without rewriting discovery when one active locked source is unavailable",
    () =>
      Effect.gen(function* () {
        const workspaceRoot = mkdtempSync(
          nodePath.join(realpathSync(tmpdir()), "axm-knowledge-manager-"),
        );
        try {
          const healthySource = nodePath.join(workspaceRoot, "sources", "healthy");
          const unavailableSource = nodePath.join(workspaceRoot, "sources", "unavailable");
          const healthyCanonical = nodePath.join(
            workspaceRoot,
            "agent_extensions",
            "_local",
            "project",
            "sources",
            "healthy",
          );
          const unavailableCanonical = nodePath.join(
            workspaceRoot,
            "agent_extensions",
            "_local",
            "project",
            "sources",
            "unavailable",
          );
          writeKnowledgePackage(healthySource, "healthy", true);
          writeKnowledgePackage(unavailableSource, "unavailable", true);
          writeKnowledgePackage(healthyCanonical, "healthy", true);
          writeKnowledgePackage(unavailableCanonical, "unavailable", true);

          const locked = {
            healthy: {
              source: { type: "path", path: "sources/healthy" },
              identity: { owner: handle("@acme"), name: extensionName("healthy") },
              resolved: { tree: treeIntegrityOfSync(healthyCanonical) },
              treeIntegrity: treeIntegrityOfSync(healthyCanonical),
            },
            unavailable: {
              source: { type: "path", path: "sources/unavailable" },
              identity: { owner: handle("@acme"), name: extensionName("unavailable") },
              resolved: { tree: treeIntegrityOfSync(unavailableCanonical) },
              treeIntegrity: treeIntegrityOfSync(unavailableCanonical),
            },
          } satisfies Readonly<Record<string, KnowledgeLockEntry>>;
          const layer = managerLayer(workspaceRoot, {
            read: {
              settings: {
                knowledge: {
                  healthy: { source: "./sources/healthy", enabled: true },
                  unavailable: {
                    source: "./sources/unavailable",
                    enabled: true,
                  },
                },
              },
              lockfile: { lockfileVersion: 1, skills: {}, knowledge: locked },
              graph: {
                packMembership: [],
                nodes: ["healthy", "unavailable"].map((name) => ({
                  type: "knowledge" as const,
                  name,
                  identity: { authority: "path", locator: `./sources/${name}` },
                  source: `./sources/${name}`,
                  enabled: true,
                  constraint: UNCONSTRAINED_DESIRED_NODE,
                  origins: [
                    { type: "settings" as const, source: `./sources/${name}`, enabled: true },
                  ],
                })),
                mcpSourceClosures: [],
                problems: [],
              },
            },
          });

          const result = yield* Effect.gen(function* () {
            const manager = yield* KnowledgeManager;
            yield* manager.sync({ dryRun: false });
            rmSync(unavailableCanonical, { recursive: true, force: true });
            rmSync(unavailableSource, { recursive: true, force: true });
            const before = readFileSync(nodePath.join(workspaceRoot, "AGENTS.md"), "utf8");
            const failure = yield* manager.sync({ dryRun: false }).pipe(Effect.flip);
            return { before, failure };
          }).pipe(Effect.provide(layer));

          expect(describeTestFailure(result.failure)).toContain("unavailable");
          expect(readFileSync(nodePath.join(workspaceRoot, "AGENTS.md"), "utf8")).toBe(
            result.before,
          );
        } finally {
          rmSync(workspaceRoot, { recursive: true, force: true });
        }
      }),
  );

  describe("sync restoring Git-hosted bundles", () => {
    const git = (cwd: string, ...args: ReadonlyArray<string>) =>
      execFileSync("git", ["-c", "user.name=AXM", "-c", "user.email=axm@example.test", ...args], {
        cwd,
        encoding: "utf8",
      }).trim();

    /**
     * A repository whose one commit holds a Knowledge bundle per name in its
     * own directory, reachable as `main`, served over file://.
     */
    const repositoryOf = (root: string, names: ReadonlyArray<string>) => {
      const repository = nodePath.join(root, "repository");
      mkdirSync(repository, { recursive: true });
      git(repository, "init", "--quiet", "--initial-branch=main");
      for (const name of names) writeKnowledgePackage(nodePath.join(repository, name), name, true);
      git(repository, "add", ".");
      git(repository, "commit", "--quiet", "-m", "bundles");
      return {
        repository,
        url: pathToFileURL(repository),
        commit: git(repository, "rev-parse", "HEAD"),
        treeOf: (name: string) => git(repository, "rev-parse", `HEAD:${name}`),
      };
    };

    /**
     * Enabled bundles locked to `url` at their revisions, none of them
     * acquired, so a sync restores each from its Git source.
     */
    const lockedGitBundles = (
      url: URL,
      bundles: ReadonlyArray<{
        readonly name: string;
        readonly revision: string;
        readonly commit: string;
        readonly tree: string;
        readonly integrityRoot: string;
      }>,
    ): Omit<WorkspaceReadTestFacts, "baseDir" | "runtimeDir"> => {
      const locatorOf = (name: string, revision: string) =>
        printSourceParams({
          type: "git",
          url,
          ref: Option.some(revision),
          subPath: Option.some(name),
        });
      return {
        settings: {
          knowledge: Object.fromEntries(
            bundles.map(({ name, revision }) => [
              name,
              { source: locatorOf(name, revision), enabled: true },
            ]),
          ),
        },
        lockfile: {
          lockfileVersion: 1,
          skills: {},
          knowledge: Object.fromEntries(
            bundles.map(({ name, revision, commit, tree, integrityRoot }) => [
              name,
              {
                source: { type: "git" as const, url, revision, path: name },
                identity: { owner: handle("@acme"), name: extensionName(name) },
                resolved: { commit, tree },
                treeIntegrity: treeIntegrityOfSync(integrityRoot),
              },
            ]),
          ),
        },
        graph: {
          packMembership: [],
          nodes: bundles.map(({ name, revision }) => ({
            type: "knowledge" as const,
            name,
            identity: { authority: "git" as const, locator: locatorOf(name, revision) },
            source: locatorOf(name, revision),
            enabled: true,
            constraint: UNCONSTRAINED_DESIRED_NODE,
            origins: [
              { type: "settings" as const, source: locatorOf(name, revision), enabled: true },
            ],
          })),
          mcpSourceClosures: [],
          problems: [],
        },
      };
    };

    /** Git finds through the real Git provider, over the layer's own filesystem. */
    const gitSources = Layer.effect(
      SourceHostProviders,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const provider = createGitSourceHostProvider();
        return {
          resolveNamedRegistry: () => Effect.die("not used"),
          find: (source, options) =>
            source.type === "git"
              ? provider
                  .find(source, options)
                  .pipe(
                    Effect.provideService(FileSystem.FileSystem, fs),
                    Effect.provideService(Path.Path, path),
                  )
              : Effect.succeed([]),
          fetch: () =>
            Effect.fail(new SourceNotResolvable({ category: "validation", detail: "not used" })),
          acquireForTransition: () =>
            Effect.fail(new SourceNotResolvable({ category: "validation", detail: "not used" })),
          cloneUrl: () => Option.none(),
          origin: () => "test",
        };
      }),
    );

    /** Run `run` against the manager over the real Git provider. */
    const restoringSync = <A, E, R>(
      workspaceRoot: string,
      read: Omit<WorkspaceReadTestFacts, "baseDir" | "runtimeDir">,
      run: (manager: KnowledgeManagerService) => Effect.Effect<A, E, R>,
    ) =>
      Effect.gen(function* () {
        const manager = yield* KnowledgeManager;
        return yield* run(manager);
      }).pipe(
        Effect.result,
        Effect.provide(managerLayer(workspaceRoot, { read, sources: gitSources })),
      );

    const withRoot = <A, E, R>(body: (root: string) => Effect.Effect<A, E, R>) =>
      Effect.gen(function* () {
        const root = mkdtempSync(nodePath.join(realpathSync(tmpdir()), "axm-knowledge-git-"));
        try {
          return yield* body(root);
        } finally {
          rmSync(root, { recursive: true, force: true });
        }
      });

    const workspaceOf = (root: string) => {
      const workspaceRoot = nodePath.join(root, "workspace");
      mkdirSync(workspaceRoot, { recursive: true });
      return workspaceRoot;
    };

    /** Every published Knowledge manifest's bundle name beneath the workspace. */
    const publishedNames = (workspaceRoot: string): ReadonlyArray<string> => {
      const found: Array<string> = [];
      const visit = (directory: string) => {
        if (!existsSync(directory)) return;
        for (const entry of readdirSync(directory, { withFileTypes: true })) {
          const child = nodePath.join(directory, entry.name);
          if (entry.isDirectory()) visit(child);
          else if (entry.name === "knowledge.json")
            found.push(String(JSON.parse(readFileSync(child, "utf8")).name));
        }
      };
      visit(nodePath.join(workspaceRoot, "agent_extensions"));
      return found.sort();
    };

    const lockedAt = (source: ReturnType<typeof repositoryOf>) => (name: string) => ({
      name,
      revision: "main",
      commit: source.commit,
      tree: source.treeOf(name),
      integrityRoot: nodePath.join(source.repository, name),
    });

    it.effect("refuses a bundle the shared checkout no longer resolves to its locked tree", () =>
      withRoot((root) =>
        Effect.gen(function* () {
          const source = repositoryOf(root, ["alpha", "beta"]);
          const workspaceRoot = workspaceOf(root);
          const outcome = yield* restoringSync(
            workspaceRoot,
            lockedGitBundles(source.url, [
              lockedAt(source)("alpha"),
              { ...lockedAt(source)("beta"), tree: source.treeOf("alpha") },
            ]),
            (manager) => manager.sync({ dryRun: false }),
          );

          expect(outcome._tag).toBe("Failure");
          if (outcome._tag === "Failure")
            expect(describeTestFailure(outcome.failure)).toContain(
              `Active Knowledge bundle could not be restored: beta. Git Knowledge source no longer resolves to locked commit/tree ${source.commit}/${source.treeOf("alpha")}: beta`,
            );
          expect(publishedNames(workspaceRoot)).toStrictEqual([]);
        }),
      ),
    );
  });
});
