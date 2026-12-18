import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";
import { decodeRelativePathSync } from "@agentxm/extension-model/unstable/path-types";
import {
  UNCONSTRAINED_DESIRED_NODE,
  AcceptedResolutionWriter,
  DesiredStateWriter,
  SettingsWriter,
  type KnowledgeLockEntry,
  type ManagedOutputPath,
  type RecordedManagedOutputRow,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  MockWorkspaceTransactionScope,
  WorkspaceReadTest,
  type WorkspaceReadTestFacts,
  extensionName,
  handle,
  treeIntegrityOfSync,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { WorkspaceFileWriteLocksLive } from "@agentxm/workspace-kernel/settlement/live";
import { FootprintRecorderTest } from "@agentxm/workspace-kernel/planning/testing";
import {
  KnowledgeManager,
  type KnowledgeManagerService,
} from "@agentxm/workspace-kernel/materialization";
import { SourceHostProviders, SourceNotResolvable } from "@agentxm/workspace-kernel/sources";
import { WorkspaceCatalogLive } from "@agentxm/workspace-kernel/sources/live";
import {
  CodingAgentRepositoryLive,
  NativeWriteAuthorityLive,
} from "@agentxm/workspace-kernel/projection/live";
import { KnowledgeManagerLive } from "./manager.js";

/** A valid acquired `handbook` bundle at its canonical root, accepted as it is. */
const acquiredHandbook = (
  workspaceRoot: string,
): Omit<WorkspaceReadTestFacts, "baseDir" | "runtimeDir"> => {
  const canonical = nodePath.join(
    workspaceRoot,
    "agent_extensions",
    "_local",
    "project",
    "sources",
    "handbook",
  );
  mkdirSync(nodePath.join(canonical, "src"), { recursive: true });
  writeFileSync(
    nodePath.join(canonical, "knowledge.json"),
    JSON.stringify({
      owner: "@acme",
      type: "knowledge",
      name: "handbook",
      version: "1.0.0",
      format: { name: "okf", version: "0.2" },
      bundleRoot: "src",
    }),
  );
  writeFileSync(
    nodePath.join(canonical, "src", "index.md"),
    '---\nokf_version: "0.2"\n---\n# Knowledge\n',
  );
  writeFileSync(
    nodePath.join(canonical, "src", "concept.md"),
    "---\ntype: concept\n---\n# A useful concept\n",
  );
  const locked: KnowledgeLockEntry = {
    source: { type: "path", path: decodeRelativePathSync("sources/handbook") },
    identity: { owner: handle("@acme"), name: extensionName("handbook") },
    resolved: { tree: treeIntegrityOfSync(canonical) },
    treeIntegrity: treeIntegrityOfSync(canonical),
  };
  return {
    settings: {
      instructionFiles: {},
      knowledge: { handbook: { source: "./sources/handbook", enabled: true } },
    },
    lockfile: { lockfileVersion: 1, skills: {}, knowledge: { handbook: locked } },
    graph: {
      packMembership: [],
      nodes: [
        {
          type: "knowledge",
          name: "handbook",
          identity: { authority: "path", locator: "./sources/handbook" },
          source: "./sources/handbook",
          enabled: true,
          constraint: UNCONSTRAINED_DESIRED_NODE,
          origins: [{ type: "settings", source: "./sources/handbook", enabled: true }],
        },
      ],
      mcpSourceClosures: [],
      problems: [],
    },
  };
};

/**
 * Run `run` against the production manager in a real temporary workspace
 * whose `AGENTS.md` starts as `# Project\n`, after `prepare` reshapes it.
 * Region rows persist across the calls `run` makes.
 */
const runManager = <A, E, R>(
  run: (manager: KnowledgeManagerService, workspaceRoot: string) => Effect.Effect<A, E, R>,
  prepare: (workspaceRoot: string) => void = () => undefined,
) =>
  Effect.gen(function* () {
    const workspaceRoot = mkdtempSync(
      nodePath.join(realpathSync(tmpdir()), "axm-knowledge-projection-apply-"),
    );
    try {
      const instructionsPath = nodePath.join(workspaceRoot, "AGENTS.md");
      writeFileSync(instructionsPath, "# Project\n");
      prepare(workspaceRoot);
      const axmDir = nodePath.join(workspaceRoot, ".axm");
      const rows = new Map<ManagedOutputPath, RecordedManagedOutputRow>();
      const layer = KnowledgeManagerLive.pipe(
        Layer.provideMerge(WorkspaceCatalogLive),
        Layer.provideMerge(CodingAgentRepositoryLive),
        Layer.provideMerge(NativeWriteAuthorityLive),
        Layer.provideMerge(
          Layer.mergeAll(
            WorkspaceReadTest({
              baseDir: workspaceRoot,
              runtimeDir: axmDir,
              ...acquiredHandbook(workspaceRoot),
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
              managedOutputRows: (kind) =>
                Effect.sync(() => (kind === "knowledge" ? new Map(rows) : new Map())),
              stageProjections: (changes) =>
                Effect.sync(() => {
                  for (const change of changes) {
                    if (change.kind !== "knowledge") continue;
                    if (change.row === undefined) rows.delete(change.path);
                    else
                      rows.set(change.path, {
                        row: change.row,
                        stale: change.row.gen === undefined,
                      });
                  }
                }),
            }),
            FootprintRecorderTest,
          ),
        ),
        Layer.provideMerge(MockWorkspaceTransactionScope(axmDir)),
        Layer.provide(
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
        Layer.provideMerge(
          Layer.provideMerge(RegistryTransportTest(FetchHttpClient.layer), NativePlatformTest),
        ),
      );
      const outcome = yield* Effect.gen(function* () {
        const manager = yield* KnowledgeManager;
        return yield* run(manager, workspaceRoot);
      }).pipe(Effect.result, Effect.provide(layer));
      return { outcome };
    } finally {
      rmSync(workspaceRoot, { recursive: true, force: true });
    }
  });

/**
 * Refresh the catalog, then compute the region generation; answers the
 * generation and the region rows the refresh recorded, keyed and generated live.
 */
const generationAfterRefresh = (manager: KnowledgeManagerService) =>
  Effect.gen(function* () {
    yield* manager.refreshCatalog();
    const rows = yield* (yield* AcceptedResolutionWriter).managedOutputRows("knowledge");
    const generation = yield* manager.regionGeneration;
    return {
      generation,
      recorded: [...rows].map(([path, { row }]) => ({ path, gen: row.gen })),
    };
  });

describe("KnowledgeManager region generation", () => {
  it.effect("keys a symlinked instruction file by the link, as a refresh records it", () =>
    Effect.gen(function* () {
      const { outcome } = yield* runManager(
        (manager, root) =>
          Effect.map(generationAfterRefresh(manager), (observed) => ({
            ...observed,
            linked: lstatSync(nodePath.join(root, "AGENTS.md")).isSymbolicLink(),
          })),
        // A link beside its referent: Knowledge's relative links refuse an
        // alias with a different parent.
        (root) => {
          rmSync(nodePath.join(root, "AGENTS.md"));
          writeFileSync(nodePath.join(root, "original.md"), "# Project\n");
          symlinkSync("original.md", nodePath.join(root, "AGENTS.md"));
        },
      );

      expect(outcome._tag).toBe("Success");
      if (outcome._tag !== "Success") return;
      const { generation, recorded, linked } = outcome.success;
      // The row is keyed by the link's own location, not its referent, and
      // the generation keyed from the admission is the one the refresh recorded.
      expect(recorded).toEqual([{ path: "AGENTS.md", gen: generation }]);
      expect(generation).toMatch(/^sha256:/);
      expect(linked).toBe(true);
    }),
  );
});
