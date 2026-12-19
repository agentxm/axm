import * as nodePath from "node:path";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";

import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import { CurrentWorkObserver, type WorkKind } from "@agentxm/host-primitives/work-observation";
import { defineSpecification } from "@agentxm/specification-metadata";
import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/common";
import { extensionRefName } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { WorkspaceInvariantFacts } from "@agentxm/workspace-kernel/projection";
import { previewSync } from "../../testing/sync-fixture.js";
import { PlanSources } from "@agentxm/workspace-kernel/planning";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";

import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
  type InstallWorld,
} from "../../testing/install-world.js";
import { makeGitSkillRepository } from "../../testing/git-repositories.js";
import { configuredUpdateRequest } from "./test-helpers.js";
import { UpdateExtensions } from "./update-extensions.js";

export const specification = defineSpecification({
  requirement: "cli/update/no-op-work-is-bounded",
  title: "Unchanged update avoids native observations",
  statement:
    "For unchanged selections of any size, update and preview shall share one HTTP index read per source and reader in each resolution phase, acquire no source content except the reads required to compare HTTP sources without sufficient identity metadata, perform no installation, repair, native output inspection or instruction tree walk, and write no workspace state.",
  class: "quality",
  characteristic: "performance",
  role: "supporting",
  goals: ["safe-repetition"],
  boundary: "platform",
  boundaryRationale:
    "Production planning, validation and settlement services run over a native temporary workspace installed from a file Registry; a recording filesystem beneath every service observes each write by path, and listings of a dedicated directory count physical walks independently of the instruction work observer.",
  methods: ["example"],
  derivedFrom: ["cli/update/settles-current-entries-before-apply"],
  supersedes: [],
  assumptions: [],
  openQuestions: [
    "If maintainers retain the absolute ban on source content reads for unchanged selections, how should update report that currency cannot be established for an HTTP source without identity metadata?",
  ],
  limitations: [
    {
      limitation:
        "The transition lock still writes its holder file, so the evidence counts writes by the paths the statement names rather than every write call.",
      retirementCondition: "Taking the workspace lock no longer writes a file.",
    },
  ],
});

/** The batch observation of which selected entries are settled in place. */
const SETTLEMENT_OBSERVATION: WorkKind = "axm.observation.selected-native";
/** One discovery of the workspace's instruction files. */
const INSTRUCTION_DISCOVERY: WorkKind = "axm.observation.instruction-tree";

const install = (world: InstallWorld, type: "skill" | "rule" | "knowledge", name: string) =>
  Effect.gen(function* () {
    const versions = [{ version: "1.0.0", body: "Accepted guidance." }];
    if (type === "skill") world.registry.writeSkill(name, versions);
    if (type === "rule") world.registry.writeRule(name, versions);
    if (type === "knowledge") world.registry.writeKnowledge(name, versions);
    yield* applyInstallAcceptingExecutionChanges(
      installRequest({
        type,
        subject: { kind: "source", source: `@acme/${toExtensionTypePlural(type)}/${name}` },
      }),
    );
  });

interface Operands {
  readonly path: string;
  readonly toPath?: string;
}

/** Every write a recorded call made under the canonical, native, settings or lockfile paths. */
const protectedWrites = (root: string) =>
  Effect.gen(function* () {
    const recorder = yield* FileSystemRecorder;
    const protectedRoots = [
      "agent_extensions",
      ".claude",
      ".agents",
      ".codex",
      "AGENTS.md",
      "CLAUDE.md",
      "axm.json",
      "axm.lock",
    ].map((path) => nodePath.join(root, path));
    // Copies and links write only their second operand; a rename writes both.
    const written: Readonly<Record<string, (call: Operands) => ReadonlyArray<string>>> = {
      writeFile: ({ path }) => [path],
      "file.write": ({ path }) => [path],
      "file.writeAll": ({ path }) => [path],
      remove: ({ path }) => [path],
      makeDirectory: ({ path }) => [path],
      truncate: ({ path }) => [path],
      chmod: ({ path }) => [path],
      utimes: ({ path }) => [path],
      rename: ({ path, toPath }) => [path, ...(toPath === undefined ? [] : [toPath])],
      copy: ({ toPath }) => (toPath === undefined ? [] : [toPath]),
      copyFile: ({ toPath }) => (toPath === undefined ? [] : [toPath]),
      link: ({ toPath }) => (toPath === undefined ? [] : [toPath]),
      symlink: ({ toPath }) => (toPath === undefined ? [] : [toPath]),
    };
    return recorder
      .calls()
      .filter((call) =>
        (written[call.method]?.(call) ?? []).some((target) =>
          protectedRoots.some((root) => target.startsWith(root)),
        ),
      )
      .map(({ method, path }) => `${method} ${nodePath.relative(root, path)}`);
  });

/** One root update, counting settlement observations while planning and while applying. */
const measuredRootUpdate = (world: InstallWorld) =>
  Effect.gen(function* () {
    const recorder = yield* FileSystemRecorder;
    const sources = yield* PlanSources;
    const acquired: Array<string> = [];
    const observed: Array<WorkKind> = [];
    const observer = {
      record: ({ kind }: { readonly kind: WorkKind }) => {
        observed.push(kind);
      },
      detailSelected: () => false,
    };
    const observations = () => {
      const kinds = observed.splice(0);
      return {
        settlement: kinds.filter((kind) => kind === SETTLEMENT_OBSERVATION).length,
        instructionDiscovery: kinds.filter((kind) => kind === INSTRUCTION_DISCOVERY).length,
      };
    };
    const fs = yield* FileSystem.FileSystem;
    const witness = nodePath.join(world.workspace.root, "instruction-walk-witness");
    yield* fs.makeDirectory(witness, { recursive: true });
    const listings = () => recorder.calls({ path: witness, method: "readDirectoryEntries" }).length;
    recorder.reset();
    return yield* Effect.gen(function* () {
      const candidate = yield* UpdateExtensions.prepare(configuredUpdateRequest({}));
      if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
      const planning = { ...observations(), directoryListings: listings() };
      const { operationResult } = yield* UpdateExtensions.previewOrApply(
        candidate,
        preapprovedPlanExecution,
      );
      return {
        outcome: deriveOperationOutcome(operationResult),
        planning,
        applying: { ...observations(), directoryListings: listings() - planning.directoryListings },
        acquired,
        // The recording beneath every service saw the update's own filesystem calls.
        recorded: recorder.calls().length > 0,
        reads: recorder
          .calls()
          .filter(
            (call) =>
              ["readFile", "readFileString", "readDirectory", "readDirectoryEntries"].includes(
                call.method,
              ) &&
              ["agent_extensions/", ".claude/", ".agents/", "CLAUDE.md", "AGENTS.md"].some(
                (prefix) => nodePath.relative(world.workspace.root, call.path).startsWith(prefix),
              ),
          )
          .map((call) => [call.method, nodePath.relative(world.workspace.root, call.path)]),
        writes: yield* protectedWrites(world.workspace.root),
      };
    }).pipe(
      Effect.provideService(CurrentWorkObserver, observer),
      Effect.provideService(PlanSources, {
        ...sources,
        acquire: (ref) =>
          Effect.suspend(() => {
            acquired.push(extensionRefName(ref));
            return sources.acquire(ref);
          }),
      }),
    );
  });

const bounded = {
  outcome: "no-op",
  planning: { settlement: 0, instructionDiscovery: 0, directoryListings: 0 },
  applying: { settlement: 0, instructionDiscovery: 0, directoryListings: 0 },
  acquired: [],
  recorded: true,
  reads: [],
  writes: [],
};

/** The end-of-preparation check must independently revisit the tree before claiming convergence. */
const verifySyncBudget = (world: InstallWorld) =>
  Effect.gen(function* () {
    const recorder = yield* FileSystemRecorder;
    const invariants = yield* WorkspaceInvariantFacts;
    const witness = nodePath.join(world.workspace.root, "instruction-walk-witness");
    const listings = () => recorder.calls({ path: witness, method: "readDirectoryEntries" }).length;
    let walks = 0;
    const checkpoints: Array<{ walks: number; listings: number }> = [];
    recorder.reset();
    const result = yield* previewSync().pipe(
      Effect.provideService(WorkspaceInvariantFacts, {
        ...invariants,
        managedOutputFactsForGraph: (graph, subjects) =>
          Effect.suspend(() => {
            checkpoints.push({ walks, listings: listings() });
            return invariants.managedOutputFactsForGraph(graph, subjects);
          }),
      }),
      Effect.provideService(CurrentWorkObserver, {
        record: ({ kind }) => {
          if (kind === INSTRUCTION_DISCOVERY) walks++;
        },
        detailSelected: () => false,
      }),
    );
    expect(result._tag).toBe("AlreadyReconciled");
    expect(checkpoints).toHaveLength(2);
    expect(checkpoints.at(-1)).toEqual({ walks: 1, listings: 1 });
    expect({ walks, listings: listings() }).toEqual({ walks: 2, listings: 2 });
  });

it.effect(
  "unchanged update avoids acquisition, writes, native inspection and instruction discovery as the workspace grows",
  () => {
    const world = makeInstallWorld({
      settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
    });
    return world.workspace
      .provide(
        Effect.gen(function* () {
          const repository = yield* Effect.acquireRelease(
            makeGitSkillRepository({ name: "vendored" }),
            (repository) => Effect.sync(repository.cleanup),
          );
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "skill",
              subject: { kind: "source", source: repository.url },
              names: ["vendored"],
            }),
          );
          yield* install(world, "skill", "review");
          expect(yield* measuredRootUpdate(world)).toEqual(bounded);
          yield* install(world, "rule", "style");
          expect(yield* measuredRootUpdate(world)).toEqual(bounded);
          yield* verifySyncBudget(world);

          yield* install(world, "skill", "release-notes");
          yield* install(world, "knowledge", "handbook");
          yield* install(world, "rule", "naming");
          expect(yield* measuredRootUpdate(world)).toEqual(bounded);
          yield* verifySyncBudget(world);
        }),
      )
      .pipe(
        Effect.scoped,
        // The recording filesystem replaces the platform one beneath every fixture layer.
        Effect.provide(
          Layer.merge(NodeServices.layer, layerRecordingFileSystem(NodeServices.layer)),
        ),
        Effect.ensuring(Effect.sync(world.cleanup)),
      );
  },
  { timeout: 60_000 }, // Installs one entry of every settling type, then updates twice.
);
