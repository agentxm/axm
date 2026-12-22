/**
 * Unit tests for SubagentManager service.
 *
 * Tests cover native-file ownership on install, observation, and removal:
 * refusing unrecorded files, aliased readers and roots, retained resource
 * binding, and withdrawal of renamed or unloadable subagents.
 */

import {
  AcceptedResolutionWriter,
  ManagedOutputPathSchema,
  UNCONSTRAINED_DESIRED_NODE,
  type DesiredNodeIdentity,
  type Lockfile,
  type SubagentLockEntry,
  type Settings,
} from "@agentxm/workspace-kernel/workspace-state";
import { NativeWriteAuthorityPermissive } from "@agentxm/workspace-kernel/agent-adapters/testing";
import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import { describe, expect, it } from "@effect/vitest";
import { afterEach, beforeEach } from "vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import {
  FileSystemRecorder,
  layerRecordingFileSystem,
  makeRecordingFileSystem,
} from "@agentxm/test-support";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";
import type { LocalSubagentRef } from "@agentxm/extension-model/unstable/extensions/refs/subagent";
import type { ConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import { codingAgentForId, type CodingAgent } from "@agentxm/workspace-kernel/agent-adapters";
import { SubagentManager } from "@agentxm/workspace-kernel/materialization";
import { CodingAgentRepository, managedOutputDigest } from "@agentxm/workspace-kernel/projection";
import {
  AcceptedResolutionWriterTest,
  WorkspaceReadTest,
  MockWorkspaceTransactionScope,
  TEST_TREE_INTEGRITY,
  treeIntegrityOfSync,
  describeTestFailure,
  exactVersion,
  extensionName,
  handle,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import { SourceHostProvidersTest } from "@agentxm/workspace-kernel/sources/testing";
import { SubagentManagerLive } from "./manager.js";
import { decodeRelativePathSync } from "@agentxm/extension-model/unstable/path-types";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { canonicalMaterializationPaths } from "@agentxm/workspace-kernel/acquisition";
import { parseNativeSubagent } from "@agentxm/extension-content";

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

const makeLocalSubagentRef = (name: string, sourcePath: string): LocalSubagentRef => ({
  type: "subagent",
  refType: "local",
  owner: handle("@acme"),
  name: extensionName(name),
  subagent: {
    name: extensionName(name),
    description: Option.none(),
  },
  source: { type: "local", path: sourcePath },
  location: `file://${sourcePath}`,
  sourcePath: `sources/${name}`,
});

const acceptedPlanner = (sourceDir: string): SubagentLockEntry => {
  const tree = treeIntegrityOfSync(sourceDir);
  return {
    source: { type: "path", path: decodeRelativePathSync("sources/planner") },
    identity: { owner: handle("@acme"), name: extensionName("planner") },
    resolved: { tree },
    treeIntegrity: tree,
  };
};

const makeSubagentContent = (name: string, description: string) =>
  `You are a ${name}. ${description}`;

const writeSubagentPackage = (packageRoot: string, name: string, description: string) => {
  nodeFs.mkdirSync(nodePath.join(packageRoot, "src"), { recursive: true });
  nodeFs.writeFileSync(
    nodePath.join(packageRoot, "subagent.json"),
    JSON.stringify({
      owner: "@acme",
      type: "subagent",
      name,
      version: "1.0.0",
      description,
      core: { instructions: `src/${name}.md` },
    }),
  );
  nodeFs.writeFileSync(
    nodePath.join(packageRoot, "src", `${name}.md`),
    makeSubagentContent(name, description),
  );
};

const makeMockCodingAgent = (
  id: ConfigurableAgentId,
  overrides?: Partial<CodingAgent>,
): CodingAgent => ({
  id,
  resolveNativeReadLocations: codingAgentForId(id).resolveNativeReadLocations,
  resolveEffectiveSkillsDir: () => Effect.succeed({ _tag: "unsupported", reason: "not used" }),
  resolveEffectiveSubagentsDir: ({ workspaceRoot }) =>
    Effect.succeed({
      _tag: "supported",
      dir: nodePath.join(workspaceRoot, ".claude/agents"),
      warnings: [],
    }),
  addSubagent: () =>
    Effect.succeed({
      _tag: "success",
      renderedFilePaths: [`.claude/agents/test-agent.md`],
      warnings: [],
    }),
  removeSubagent: () =>
    Effect.succeed({
      _tag: "success",
      renderedFilePaths: [],
      warnings: [],
    }),
  ...overrides,
});

const TEST_REGISTRY_ENDPOINT = decodeRegistryEndpointSync("https://registry.agentxm.ai");

const makeTestLayer = (overrides?: {
  readonly agents?: ReadonlyArray<CodingAgent>;
  readonly axmDir?: string;
  readonly configuredSubagents?: NonNullable<Settings["subagents"]>;
  readonly lockedSubagents?: Readonly<Record<string, SubagentLockEntry>>;
}) => {
  const axmDir = overrides?.axmDir ?? "/tmp/test-project/.axm";
  const testAgents = overrides?.agents ?? [makeMockCodingAgent("claude-code")];
  const configuredSubagents = overrides?.configuredSubagents ?? {};
  // A Registry locator binds to the default Registry; any other names its source.
  const identityOf = (source: string): DesiredNodeIdentity =>
    source.startsWith("@")
      ? {
          authority: "registry",
          fqn: source,
          registry: { sourceName: "agentxm", endpoint: TEST_REGISTRY_ENDPOINT },
        }
      : { authority: "git", locator: source };
  const graph = {
    packMembership: [],
    // A configuration-only entry declares no source, so it contributes no node
    // of its own; these fixtures describe declared subagents.
    nodes: Object.entries(configuredSubagents).flatMap(([name, entry]) => {
      const source = typeof entry === "string" ? entry : entry.source;
      if (source === undefined) return [];
      const enabled = typeof entry === "string" || entry.enabled !== false;
      return [
        {
          type: "subagent" as const,
          name,
          identity: identityOf(source),
          source,
          enabled,
          constraint: UNCONSTRAINED_DESIRED_NODE,
          origins: [{ type: "settings" as const, source, enabled }],
        },
      ];
    }),
    mcpSourceClosures: [],
    problems: [],
  };

  const agentRepoLayer = Layer.succeed(CodingAgentRepository, {
    get: (id) => {
      const found = testAgents.find((a) => a.id === id);
      if (found === undefined) {
        return Effect.die(new Error(`Agent ${id} not declared in fixture`));
      }
      return Effect.succeed(found);
    },
    all: Effect.succeed(testAgents),
    getConfiguredAgents: () => Effect.succeed(testAgents),
    getMaterializationAgents: () => Effect.succeed(testAgents),
    getUnknownConfiguredAgentIds: () => Effect.succeed([]),
  });

  const lockfile: Lockfile = {
    lockfileVersion: 1,
    skills: {},
    subagents: overrides?.lockedSubagents ?? {},
  };
  return SubagentManagerLive.pipe(
    Layer.provideMerge(
      WorkspaceReadTest({
        baseDir: nodePath.dirname(axmDir),
        runtimeDir: axmDir,
        settings: {
          agents: testAgents.map(({ id }) => id),
          subagents: configuredSubagents,
        },
        lockfile,
        graph,
      }),
    ),
    // Projection rows the manager stages are what its next observation reads.
    Layer.provideMerge(AcceptedResolutionWriterTest(lockfile)),
    Layer.provideMerge(MockWorkspaceTransactionScope(axmDir)),
    Layer.provide(agentRepoLayer),
    Layer.provide(SourceHostProvidersTest()),
    Layer.provideMerge(
      Layer.mergeAll(
        Layer.provideMerge(
          RegistryTransportTest(FetchHttpClient.layer),
          // Every filesystem call is recorded, so a test can count per-path work.
          Layer.mergeAll(NativePlatformTest, layerRecordingFileSystem(NodeFileSystem.layer)),
        ),
        NativeWriteAuthorityPermissive,
      ),
    ),
  );
};

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("SubagentManager", () => {
  describe("materializeInstall", () => {
    let tmpDir: string;

    beforeEach(() => {
      tmpDir = nodeFs.mkdtempSync(nodePath.join(nodeFs.realpathSync(nodeOs.tmpdir()), "axm-test-"));
    });

    afterEach(() => {
      nodeFs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it.effect(
      "rejects an unrecorded differing native file before publishing canonical content",
      () => {
        const sourceDir = nodePath.join(tmpDir, "source/planner");
        writeSubagentPackage(sourceDir, "planner", "Plans work");
        const projectDir = nodePath.join(tmpDir, "project");
        const native = nodePath.join(projectDir, ".claude/agents/planner.md");
        nodeFs.mkdirSync(nodePath.dirname(native), { recursive: true });
        const foreign =
          "<!-- axm:file v=1 ext=@foreign/subagents/planner src=foreign/planner.md -->\nForeign\n";
        nodeFs.writeFileSync(native, foreign);
        return Effect.gen(function* () {
          const manager = yield* SubagentManager;
          const error = yield* manager
            .materializeInstall({ ref: makeLocalSubagentRef("planner", sourceDir) })
            .pipe(Effect.flip);
          expect(describeTestFailure(error)).toContain(
            `AXM has no record of writing this subagent file: ${native}`,
          );
          expect(nodeFs.existsSync(nodePath.join(projectDir, "agent_extensions"))).toBe(false);
          expect(nodeFs.readFileSync(native, "utf8")).toBe(foreign);
        }).pipe(Effect.provide(makeTestLayer({ axmDir: nodePath.join(projectDir, ".axm") })));
      },
    );

    it.effect("refuses an unreadable native destination in preview and before publication", () => {
      const sourceDir = nodePath.join(tmpDir, "source/planner");
      writeSubagentPackage(sourceDir, "planner", "Plans work");
      const projectDir = nodePath.join(tmpDir, "project");
      const native = nodePath.join(projectDir, ".claude/agents/planner.md");
      // A directory at the planned file path fails reads even for a privileged runner.
      nodeFs.mkdirSync(native, { recursive: true });
      return Effect.gen(function* () {
        const manager = yield* SubagentManager;
        const ref = makeLocalSubagentRef("planner", sourceDir);
        const preview = yield* manager
          .projectionObservation(ref, { sourceRoot: sourceDir })
          .pipe(Effect.flip);
        const install = yield* manager.materializeInstall({ ref }).pipe(Effect.flip);
        for (const failure of [preview, install]) {
          expect(failure).toMatchObject({
            _tag: "SubagentDefinitionInvalid",
            detail: `Cannot read planned Subagent file ${native}`,
          });
        }
        expect(nodeFs.existsSync(nodePath.join(projectDir, "agent_extensions"))).toBe(false);
        expect(nodeFs.statSync(native).isDirectory()).toBe(true);
      }).pipe(Effect.provide(makeTestLayer({ axmDir: nodePath.join(projectDir, ".axm") })));
    });

    it.effect("rejects incompatible shared readers before canonical publication", () => {
      const sourceDir = nodePath.join(tmpDir, "source/planner");
      writeSubagentPackage(sourceDir, "planner", "Plans work");
      nodeFs.writeFileSync(
        nodePath.join(sourceDir, "subagent.json"),
        JSON.stringify({
          owner: "@acme",
          type: "subagent",
          name: "planner",
          version: "1.0.0",
          description: "Plans work",
          core: { instructions: "src/planner.md" },
          implementations: {
            "claude-code": { kind: "customized", configuration: { model: "first" } },
            cursor: { kind: "customized", configuration: { model: "second" } },
          },
        }),
      );
      const projectDir = nodePath.join(tmpDir, "project");
      const agents = [makeMockCodingAgent("claude-code"), makeMockCodingAgent("cursor")];
      return Effect.gen(function* () {
        const manager = yield* SubagentManager;
        const error = yield* manager
          .materializeInstall({ ref: makeLocalSubagentRef("planner", sourceDir) })
          .pipe(Effect.flip);
        expect(describeTestFailure(error)).toContain("incompatible Subagent bytes");
        expect(nodeFs.existsSync(nodePath.join(projectDir, "agent_extensions"))).toBe(false);
      }).pipe(Effect.provide(makeTestLayer({ axmDir: nodePath.join(projectDir, ".axm"), agents })));
    });

    it.effect(
      "applies one prepared physical output for aliased readers and preserves their hand edits",
      () => {
        const sourceDir = nodePath.join(tmpDir, "source", "planner");
        writeSubagentPackage(sourceDir, "planner", "Plans work");
        const projectDir = nodePath.join(tmpDir, "project");
        const axmDir = nodePath.join(projectDir, ".axm");
        const physical = nodePath.join(projectDir, ".claude/agents");
        const alias = nodePath.join(projectDir, ".cursor/agents");
        nodeFs.mkdirSync(physical, { recursive: true });
        nodeFs.mkdirSync(nodePath.dirname(alias), { recursive: true });
        nodeFs.symlinkSync(physical, alias, "dir");
        const native = nodePath.join(physical, "planner.md");
        return Effect.gen(function* () {
          const manager = yield* SubagentManager;
          const accepted = yield* AcceptedResolutionWriter;
          const ref = makeLocalSubagentRef("planner", sourceDir);
          const first = yield* manager.materializeInstall({ ref });
          expect(first.observation.agents).toEqual(["claude-code", "cursor"]);
          expect(first.observation.targets).toEqual([
            { path: ".claude/agents/planner.md", agentIds: ["claude-code", "cursor"] },
          ]);
          expect((yield* accepted.managedOutputRows("subagents")).size).toBe(1);
          expect(nodeFs.readFileSync(native, "utf8")).toContain("Plans work");
          nodeFs.writeFileSync(native, "Shared hand edit\n");
          const second = yield* manager.materializeInstall({ ref });
          expect(second.observation.targets).toEqual(first.observation.targets);
          expect(nodeFs.readFileSync(native, "utf8")).toBe("Shared hand edit\n");
          expect(nodeFs.readlinkSync(alias)).toBe(physical);
          expect((yield* accepted.managedOutputRows("subagents")).size).toBe(1);
        }).pipe(
          Effect.provide(
            makeTestLayer({
              axmDir,
              lockedSubagents: { planner: acceptedPlanner(sourceDir) },
              agents: [codingAgentForId("claude-code"), codingAgentForId("cursor")],
            }),
          ),
        );
      },
    );

    it.effect(
      "binds staged resources to retained content and observes changes after acquisition ends",
      () => {
        const sourceDir = nodePath.join(tmpDir, "source", "planner");
        writeSubagentPackage(sourceDir, "planner", "Plans work");
        nodeFs.writeFileSync(
          nodePath.join(sourceDir, "subagent.json"),
          JSON.stringify({
            owner: "@acme",
            type: "subagent",
            name: "planner",
            version: "1.0.0",
            description: "Plans work",
            core: { instructions: "src/planner.md" },
            implementations: {
              codex: {
                kind: "customized",
                configuration: { model_instructions_file: "instructions.md" },
              },
            },
          }),
        );
        nodeFs.writeFileSync(
          nodePath.join(sourceDir, "instructions.md"),
          "Review the complete plan.",
        );
        const projectDir = nodePath.join(tmpDir, "project");
        const axmDir = nodePath.join(projectDir, ".axm");
        nodeFs.mkdirSync(axmDir, { recursive: true });
        const actual = codingAgentForId("codex");
        return Effect.gen(function* () {
          const manager = yield* SubagentManager;
          const ref = makeLocalSubagentRef("planner", sourceDir);
          yield* manager.materializeInstall({ ref });
          const placement = yield* actual.resolveEffectiveSubagentsDir({
            workspaceRoot: projectDir,
            scope: "project",
          });
          expect(placement._tag).toBe("supported");
          if (placement._tag !== "supported") return;
          const native = nodePath.join(placement.dir, "planner.toml");
          const definition = yield* parseNativeSubagent({
            agentId: "codex",
            source: "planner.toml",
            content: nodeFs.readFileSync(native, "utf8"),
          });
          const resource = definition.configuration["model_instructions_file"];
          expect(typeof resource).toBe("string");
          if (typeof resource !== "string") return;
          expect(resource).toContain(nodePath.join(projectDir, "agent_extensions"));
          nodeFs.rmSync(sourceDir, { recursive: true });
          expect(nodeFs.readFileSync(resource, "utf8")).toBe("Review the complete plan.");
          expect((yield* manager.projectionObservation(ref)).current).toBe(true);
          nodeFs.writeFileSync(resource, "Review the updated plan.");
          expect((yield* manager.projectionObservation(ref)).current).toBe(false);
        }).pipe(Effect.provide(makeTestLayer({ axmDir, agents: [actual] })));
      },
    );

    it.effect("keys written files physically when the workspace root is an alias", () => {
      const sourceDir = nodePath.join(tmpDir, "source", "planner");
      writeSubagentPackage(sourceDir, "planner", "Plans work");
      // The workspace is named through a link while writes address the
      // physical file, as an aliased temp or checkout path does.
      const realDir = nodePath.join(tmpDir, "real-project");
      const projectDir = nodePath.join(tmpDir, "project");
      nodeFs.mkdirSync(nodePath.join(realDir, ".axm"), { recursive: true });
      nodeFs.symlinkSync(realDir, projectDir, "dir");
      const axmDir = nodePath.join(projectDir, ".axm");
      const native = nodePath.join(realDir, ".claude/agents/planner.md");
      const unit = ManagedOutputPathSchema.make(".claude/agents/planner.md");
      return Effect.gen(function* () {
        const manager = yield* SubagentManager;
        const accepted = yield* AcceptedResolutionWriter;
        const ref = makeLocalSubagentRef("planner", sourceDir);
        yield* manager.materializeInstall({ ref });
        expect([...(yield* accepted.managedOutputRows("subagents")).keys()]).toEqual([unit]);
        expect((yield* manager.projectionObservation(ref)).current).toBe(true);

        yield* manager.materializeInstall({ ref });
        expect([...(yield* accepted.managedOutputRows("subagents")).keys()]).toEqual([unit]);

        yield* manager.materializeDeactivate({ target: { type: "subagent", name: "planner" } });
        expect(nodeFs.existsSync(native)).toBe(false);
        expect((yield* accepted.managedOutputRows("subagents")).size).toBe(0);
      }).pipe(
        Effect.provide(
          makeTestLayer({
            axmDir,
            agents: [codingAgentForId("claude-code")],
            configuredSubagents: { planner: { source: "path:sources/planner", enabled: true } },
            lockedSubagents: { planner: acceptedPlanner(sourceDir) },
          }),
        ),
      );
    });

    it.effect("previews each planned write with how the replaced file compares", () => {
      const sourceDir = nodePath.join(tmpDir, "source", "planner");
      writeSubagentPackage(sourceDir, "planner", "Plans work");
      const projectDir = nodePath.join(tmpDir, "project");
      const axmDir = nodePath.join(projectDir, ".axm");
      nodeFs.mkdirSync(axmDir, { recursive: true });
      const native = nodePath.join(projectDir, ".claude/agents/planner.md");
      const actual = codingAgentForId("claude-code");
      return Effect.gen(function* () {
        const manager = yield* SubagentManager;
        const accepted = yield* AcceptedResolutionWriter;
        const ref = makeLocalSubagentRef("planner", sourceDir);
        const options = { sourceRoot: sourceDir };
        expect((yield* manager.projectionObservation(ref, options)).targets).toEqual([
          { path: ".claude/agents/planner.md", change: "created" },
        ]);
        yield* manager.materializeInstall({ ref });
        expect((yield* manager.projectionObservation(ref, options)).targets).toBeUndefined();

        writeSubagentPackage(sourceDir, "planner", "Plans work carefully");
        expect((yield* manager.projectionObservation(ref, options)).targets).toEqual([
          { path: ".claude/agents/planner.md", change: "updated", lastWrite: "matches" },
        ]);
        nodeFs.writeFileSync(native, "Edited by hand\n");
        const rowsBefore = yield* accepted.managedOutputRows("subagents");
        const observed = yield* manager.projectionObservation(ref, options);
        expect(observed.current).toBe(false);
        expect(observed.targets).toEqual([
          { path: ".claude/agents/planner.md", change: "updated", lastWrite: "modified" },
        ]);
        // Observing never writes the file or its row.
        expect(nodeFs.readFileSync(native, "utf8")).toBe("Edited by hand\n");
        expect(yield* accepted.managedOutputRows("subagents")).toEqual(rowsBefore);
      }).pipe(Effect.provide(makeTestLayer({ axmDir, agents: [actual] })));
    });
  });

  describe("materializeUninstall", () => {
    it.effect(
      "withdraws recorded native files and keeps unrecorded copies at additional reader locations",
      () => {
        const tmpDir = nodeFs.mkdtempSync(
          nodePath.join(nodeFs.realpathSync(nodeOs.tmpdir()), "axm-subagent-additional-"),
        );
        const sourceDir = nodePath.join(tmpDir, "additional-source/planner");
        writeSubagentPackage(sourceDir, "planner", "Plans work");
        const projectDir = nodePath.join(tmpDir, "additional-project");
        const axmDir = nodePath.join(projectDir, ".axm");
        nodeFs.mkdirSync(axmDir, { recursive: true });
        const actual = codingAgentForId("claude-code");
        const agent: CodingAgent = {
          ...actual,
          resolveNativeReadLocations: (args) =>
            actual.resolveNativeReadLocations(args).pipe(
              Effect.map((locations) => {
                const primary = locations[0];
                return args.kind !== "subagent" || primary === undefined
                  ? locations
                  : [
                      ...locations,
                      { ...primary, path: nodePath.join(args.workspaceRoot, ".additional-agents") },
                    ];
              }),
            ),
        };
        return Effect.gen(function* () {
          const manager = yield* SubagentManager;
          const recording = yield* FileSystemRecorder;
          const hookOrMcp = nodePath.join(projectDir, ".qwen/settings.json");
          const skillContainer = nodePath.join(projectDir, ".claude/skills");
          const unrelated = nodePath.join(projectDir, ".additional-agents/another.md");
          const expectOnlySubagentDemand = () => {
            expect(recording.contentReads(hookOrMcp)).toBe(0);
            expect(recording.calls({ path: skillContainer, method: "readDirectory" })).toHaveLength(
              0,
            );
            expect(recording.calls({ path: unrelated })).toHaveLength(0);
          };
          recording.reset();
          yield* manager.materializeInstall({ ref: makeLocalSubagentRef("planner", sourceDir) });
          const nativeFile = nodePath.join(projectDir, ".claude/agents/planner.md");
          const additionalFile = nodePath.join(projectDir, ".additional-agents/planner.md");
          nodeFs.mkdirSync(nodePath.dirname(additionalFile));
          nodeFs.copyFileSync(nativeFile, additionalFile);
          nodeFs.writeFileSync(unrelated, "Independent Subagent");
          expectOnlySubagentDemand();
          expect(
            recording.calls({ path: nodePath.dirname(additionalFile), method: "readDirectory" }),
          ).toHaveLength(0);
          recording.reset();
          const result = yield* manager.materializeDeactivate({
            target: { type: "subagent", name: "planner" },
          });
          // The recorded write is withdrawn; a copy AXM never wrote is kept
          // and reported, whatever its bytes.
          expectOnlySubagentDemand();
          expect(
            recording.calls({ path: nodePath.dirname(additionalFile), method: "readDirectory" })
              .length,
          ).toBeGreaterThan(0);
          expect(nodeFs.existsSync(nativeFile)).toBe(false);
          expect(nodeFs.existsSync(additionalFile)).toBe(true);
          expect(result.observation.nativeLocations).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                address: expect.objectContaining({ path: nativeFile }),
                state: "removed",
                ownership: "absent",
              }),
              expect.objectContaining({
                address: expect.objectContaining({ path: additionalFile }),
                state: "retained",
              }),
            ]),
          );
          expect(
            (yield* (yield* AcceptedResolutionWriter).managedOutputRows("subagents")).size,
          ).toBe(0);
        }).pipe(
          Effect.provide(
            makeTestLayer({
              axmDir,
              agents: [agent],
              configuredSubagents: { planner: { source: "path:sources/planner", enabled: true } },
              lockedSubagents: { planner: acceptedPlanner(sourceDir) },
            }),
          ),
          Effect.ensuring(
            Effect.sync(() => nodeFs.rmSync(tmpDir, { recursive: true, force: true })),
          ),
        );
      },
    );
  });

  describe("native file ownership", () => {
    let tmpDir: string;

    beforeEach(() => {
      tmpDir = nodeFs.mkdtempSync(
        nodePath.join(nodeFs.realpathSync(nodeOs.tmpdir()), "axm-subagent-work-"),
      );
    });

    afterEach(() => {
      nodeFs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it.effect("observes a deleted recorded file as not current", () => {
      const sourceDir = nodePath.join(tmpDir, "source", "planner");
      writeSubagentPackage(sourceDir, "planner", "Plans work");
      const projectDir = nodePath.join(tmpDir, "project");
      const axmDir = nodePath.join(projectDir, ".axm");
      nodeFs.mkdirSync(axmDir, { recursive: true });
      const native = nodePath.join(projectDir, ".claude/agents/planner.md");
      return Effect.gen(function* () {
        const manager = yield* SubagentManager;
        const ref = makeLocalSubagentRef("planner", sourceDir);
        yield* manager.materializeInstall({ ref });
        expect(yield* manager.projectionObservation(ref)).toMatchObject({
          present: true,
          current: true,
        });

        // A recorded file that is gone reads as not current and as created.
        nodeFs.rmSync(native);
        const missing = yield* manager.projectionObservation(ref);
        expect(missing).toMatchObject({ present: false, current: false });
        expect(missing.targets).toEqual([{ path: ".claude/agents/planner.md", change: "created" }]);
      }).pipe(Effect.provide(makeTestLayer({ axmDir, agents: [codingAgentForId("claude-code")] })));
    });

    /** An accepted Registry Subagent whose canonical package is on disk. */
    const registryCanonicalFixture = () => {
      const projectDir = nodePath.join(tmpDir, "project");
      const canonicalDir = nodePath.join(
        projectDir,
        "agent_extensions",
        "registry.agentxm.ai",
        "@acme",
        "subagents",
        "planner",
      );
      writeSubagentPackage(canonicalDir, "planner", "Plans work");
      return {
        canonicalDir,
        manifest: nodePath.join(canonicalDir, "subagent.json"),
        layer: makeTestLayer({
          axmDir: nodePath.join(projectDir, ".axm"),
          configuredSubagents: { planner: { source: "@acme/subagents/planner", enabled: true } },
          lockedSubagents: {
            planner: {
              source: { type: "registry", url: TEST_REGISTRY_ENDPOINT },
              identity: { owner: handle("@acme"), name: extensionName("planner") },
              resolved: {
                version: exactVersion("1.0.0"),
                integrity: "sha512-test",
                publisherBindingId: "hbnd_test",
              },
              treeIntegrity: TEST_TREE_INTEGRITY,
            },
          },
        }),
      };
    };

    /** A native file AXM recorded writing, with the bytes it recorded. */
    const recordNativeFile = (projectDir: string, unit: string, content: string) =>
      Effect.gen(function* () {
        const file = nodePath.join(projectDir, unit);
        nodeFs.mkdirSync(nodePath.dirname(file), { recursive: true });
        nodeFs.writeFileSync(file, content);
        const accepted = yield* AcceptedResolutionWriter;
        yield* accepted.withBatch(
          accepted.stageProjections([
            {
              kind: "subagents",
              path: ManagedOutputPathSchema.make(unit),
              row: { output: yield* managedOutputDigest(content) },
            },
          ]),
        );
        return file;
      });

    it.effect("withdraws the native names the observed accepted package renders", () => {
      const { canonicalDir, manifest, layer } = registryCanonicalFixture();
      // The package renders under a native name other than its own.
      nodeFs.writeFileSync(
        manifest,
        JSON.stringify({
          owner: "@acme",
          type: "subagent",
          name: "planner",
          version: "1.0.0",
          description: "Plans work",
          core: { name: "reviewer", instructions: "src/planner.md" },
        }),
      );
      const native = nodePath.join(tmpDir, "project", ".claude/agents/reviewer.md");
      nodeFs.mkdirSync(nodePath.dirname(native), { recursive: true });
      nodeFs.writeFileSync(native, "Reviewer as AXM wrote it\n");
      return Effect.gen(function* () {
        const manager = yield* SubagentManager;
        const accepted = yield* AcceptedResolutionWriter;
        yield* accepted.withBatch(
          accepted.stageProjections([
            {
              kind: "subagents",
              path: ManagedOutputPathSchema.make(".claude/agents/reviewer.md"),
              row: { output: yield* managedOutputDigest("Reviewer as AXM wrote it\n") },
            },
          ]),
        );
        const result = yield* manager.materializeUninstall({
          target: { type: "subagent", name: "planner" },
        });
        expect(nodeFs.existsSync(native)).toBe(false);
        expect(result.observation.targets).toEqual([
          { path: ".claude/agents/reviewer.md", agentIds: ["claude-code"] },
        ]);
        expect((yield* accepted.managedOutputRows("subagents")).size).toBe(0);
        expect(nodeFs.existsSync(canonicalDir)).toBe(false);
      }).pipe(Effect.provide(layer));
    });

    /**
     * The accepted package renders under a native name other than its own, and
     * that name's file is recorded: its stem is no declared name, so orphan
     * cleanup derives every declared Subagent's names.
     */
    const renamedNativeFixture = () => {
      const fixture = registryCanonicalFixture();
      nodeFs.writeFileSync(
        fixture.manifest,
        JSON.stringify({
          owner: "@acme",
          type: "subagent",
          name: "planner",
          version: "1.0.0",
          description: "Plans work",
          core: { name: "reviewer", instructions: "src/planner.md" },
        }),
      );
      return {
        ...fixture,
        instructions: nodePath.join(fixture.canonicalDir, "src", "planner.md"),
      };
    };

    it.effect("treats nothing as orphaned when a declared subagent cannot be loaded", () => {
      const { instructions, layer } = renamedNativeFixture();
      nodeFs.rmSync(instructions);
      return Effect.gen(function* () {
        const manager = yield* SubagentManager;
        const accepted = yield* AcceptedResolutionWriter;
        const native = yield* recordNativeFile(
          nodePath.join(tmpDir, "project"),
          ".claude/agents/reviewer.md",
          "Reviewer as AXM wrote it\n",
        );
        const result = yield* manager.materializeDeactivate({
          target: { type: "subagent", name: "planner" },
        });
        // Without a loadable package no declared names are known, so the
        // recorded file of another name is kept with its row.
        expect(nodeFs.existsSync(native)).toBe(true);
        expect(result.observation.targets).toEqual([]);
        expect((yield* accepted.managedOutputRows("subagents")).size).toBe(1);
      }).pipe(Effect.provide(layer));
    });

    it.effect("retires a canonical package whose content cannot be loaded", () => {
      const { canonicalDir, layer } = registryCanonicalFixture();
      // The manifest names an instruction file the package does not hold.
      nodeFs.rmSync(nodePath.join(canonicalDir, "src", "planner.md"));
      return Effect.gen(function* () {
        const manager = yield* SubagentManager;
        const accepted = yield* AcceptedResolutionWriter;
        const native = yield* recordNativeFile(
          nodePath.join(tmpDir, "project"),
          ".claude/agents/planner.md",
          "Planner as AXM wrote it\n",
        );
        const result = yield* manager.materializeUninstall({
          target: { type: "subagent", name: "planner" },
        });
        // Without a loadable package the Subagent's own name is withdrawn.
        expect(nodeFs.existsSync(native)).toBe(false);
        expect(result.observation.targets).toEqual([
          { path: ".claude/agents/planner.md", agentIds: ["claude-code"] },
        ]);
        expect((yield* accepted.managedOutputRows("subagents")).size).toBe(0);
        expect(nodeFs.existsSync(canonicalDir)).toBe(false);
      }).pipe(Effect.provide(layer));
    });

    it.effect("never loads a manifest that escapes its package to derive native names", () => {
      const { canonicalDir, manifest, layer } = registryCanonicalFixture();
      const outside = nodePath.join(tmpDir, "outside.json");
      nodeFs.renameSync(manifest, outside);
      nodeFs.symlinkSync(outside, manifest);
      return Effect.gen(function* () {
        const manager = yield* SubagentManager;
        const recording = yield* FileSystemRecorder;
        const accepted = yield* AcceptedResolutionWriter;
        const native = yield* recordNativeFile(
          nodePath.join(tmpDir, "project"),
          ".claude/agents/planner.md",
          "Planner as AXM wrote it\n",
        );
        recording.reset();
        const result = yield* manager.materializeDeactivate({
          target: { type: "subagent", name: "planner" },
        });
        // The contained loader refuses the linked manifest before reading it.
        expect(recording.contentReads(outside)).toBe(0);
        // The names fall back to the Subagent's own, which is withdrawn.
        expect(nodeFs.existsSync(native)).toBe(false);
        expect(result.observation.targets).toEqual([
          { path: ".claude/agents/planner.md", agentIds: ["claude-code"] },
        ]);
        expect((yield* accepted.managedOutputRows("subagents")).size).toBe(0);
        expect(nodeFs.existsSync(canonicalDir)).toBe(true);
      }).pipe(Effect.provide(layer));
    });

    /**
     * A local Subagent installed once from its source, and a ref to the same
     * package whose location is its canonical copy: installing that ref
     * acquires the canonical tree in place.
     */
    const inPlaceFixture = () => {
      const sourceDir = nodePath.join(tmpDir, "source", "planner");
      writeSubagentPackage(sourceDir, "planner", "Plans work");
      const projectDir = nodePath.join(tmpDir, "project");
      const axmDir = nodePath.join(projectDir, ".axm");
      nodeFs.mkdirSync(axmDir, { recursive: true });
      const canonicalDir = nodePath.join(
        projectDir,
        "agent_extensions",
        "_local",
        "project",
        "sources",
        "planner",
      );
      return {
        sourceDir,
        canonicalDir,
        native: nodePath.join(projectDir, ".claude/agents/planner.md"),
        source: makeLocalSubagentRef("planner", sourceDir),
        inPlace: makeLocalSubagentRef("planner", canonicalDir),
        layer: makeTestLayer({ axmDir, agents: [codingAgentForId("claude-code")] }),
      };
    };

    it.effect("refuses a file that appears after validation when it is written in place", () => {
      const { canonicalDir, native, inPlace, layer } = inPlaceFixture();
      writeSubagentPackage(canonicalDir, "planner", "Plans work");
      const foreign = "Foreign planner\n";
      return Effect.gen(function* () {
        const manager = yield* SubagentManager;
        const accepted = yield* AcceptedResolutionWriter;
        const base = yield* FileSystem.FileSystem;
        // A foreign writer creates the native file once the package has been
        // loaded for validation before acquisition.
        let loads = 0;
        const { fileSystem } = makeRecordingFileSystem({
          ...base,
          realPath: (path) =>
            Effect.andThen(
              Effect.sync(() => {
                if (path !== canonicalDir || ++loads !== 2) return;
                nodeFs.mkdirSync(nodePath.dirname(native), { recursive: true });
                nodeFs.writeFileSync(native, foreign);
              }),
              base.realPath(path),
            ),
        });
        const error = yield* manager
          .materializeInstall({ ref: inPlace })
          .pipe(Effect.provideService(FileSystem.FileSystem, fileSystem), Effect.flip);
        expect(loads).toBeGreaterThanOrEqual(2);
        expect(describeTestFailure(error)).toContain(
          `AXM has no record of writing this subagent file: ${native}`,
        );
        expect(nodeFs.readFileSync(native, "utf8")).toBe(foreign);
        expect((yield* accepted.managedOutputRows("subagents")).size).toBe(0);
      }).pipe(Effect.provide(layer));
    });

    it.effect("judges a staged copy on the bytes its own native destination holds", () => {
      const { canonicalDir, source, layer } = inPlaceFixture();
      // The native directory resolves into the package's staging tree, which a
      // prior interruption left without the planned file.
      const { stagingPath } = canonicalMaterializationPaths(canonicalDir);
      nodeFs.mkdirSync(nodePath.join(stagingPath, "src"), { recursive: true });
      const agents = nodePath.join(tmpDir, "project", ".claude", "agents");
      nodeFs.mkdirSync(nodePath.dirname(agents), { recursive: true });
      nodeFs.symlinkSync(nodePath.join(stagingPath, "src"), agents, "dir");
      return Effect.gen(function* () {
        const manager = yield* SubagentManager;
        const error = yield* manager.materializeInstall({ ref: source }).pipe(Effect.flip);
        // Staging copies the authored `src/planner.md` there before its
        // validation, which reads that file fresh and refuses it.
        expect(error).toMatchObject({
          _tag: "SubagentNativeConflict",
          problem: { code: "projection-output-unrecorded" },
        });
        expect(nodeFs.existsSync(canonicalDir)).toBe(false);
      }).pipe(Effect.provide(layer));
    });
  });
});
