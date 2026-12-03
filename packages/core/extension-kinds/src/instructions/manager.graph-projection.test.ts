/**
 * Regression tests for graph-derived Rules region rendering.
 *
 * The managed Rules region is an aggregate ownership unit: every write must
 * render the complete contributor set from the desired-state graph, including
 * Pack-contributed rules that never appear in settings. These tests cover the
 * cross-pack removal and incomplete-graph cases behind the last-writer-wins
 * projection defect, refusal of drifted contributor trees, and a symlinked or
 * escaping instruction target.
 */

import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import {
  UNCONSTRAINED_DESIRED_NODE,
  RulesLockMapSchema,
  type RulesLockMap,
  type DesiredExtensionNode,
  type DesiredStateGraph,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  desiredConstraintOf,
  WorkspaceReadTest,
  AcceptedResolutionWriterTest,
  MockWorkspaceTransactionScope,
  treeIntegrityOfSync,
  extensionName,
  handle,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "@effect/vitest";
import { afterEach, beforeEach } from "vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { WorkspaceFileWriteLocksLive } from "@agentxm/workspace-kernel/settlement/live";
import * as Option from "effect/Option";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as Schema from "effect/Schema";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";
import {
  SourceHostProviders,
  type SourceHostProvidersService,
} from "@agentxm/workspace-kernel/sources";
import { RuleManager } from "@agentxm/workspace-kernel/materialization";
import {
  applyPlannedProjections,
  applyProjectionPlans,
  captureAgentOutputAuthority,
  observeObservedPlans,
  observeProjectionPlans,
} from "@agentxm/workspace-kernel/projection";
import {
  CodingAgentRepositoryLive,
  NativeWriteAuthorityLive,
} from "@agentxm/workspace-kernel/projection/live";
import type { LocalRuleRef } from "@agentxm/extension-model/unstable/extensions/refs/rule";
import { RuleManagerLive } from "./manager.js";
import { WorkspaceCatalogLive } from "@agentxm/workspace-kernel/sources/live";

const OWNER = "@acme";

const providersStub: SourceHostProvidersService = {
  resolveNamedRegistry: () => Effect.die("not used"),
  find: () => Effect.die("not used"),
  fetch: () => Effect.die("not used"),
  acquireForTransition: () => Effect.die("not used"),
  cloneUrl: () => Option.none(),
  origin: () => "registry",
};

const decodeLockMap = Schema.decodeUnknownSync(RulesLockMapSchema);

const registryLock = (baseDir: string, name: string, version = "1.0.0") => ({
  source: { type: "registry", url: "https://registry.agentxm.ai" },
  identity: { owner: OWNER, name },
  resolved: {
    version,
    integrity: `sha512-${"A".repeat(86)}==`,
    publisherBindingId: "hbnd_test",
  },
  treeIntegrity: treeIntegrityOfSync(
    nodePath.join(baseDir, "agent_extensions", "registry.agentxm.ai", OWNER, "rules", name),
  ),
});

const settingsRuleNode = (name: string): DesiredExtensionNode => ({
  type: "rule",
  name,
  identity: {
    authority: "registry",
    fqn: `${OWNER}/rules/${name}`,
    registry: {
      sourceName: "agentxm",
      endpoint: decodeRegistryEndpointSync("https://registry.agentxm.ai"),
    },
  },
  source: `agentxm:${OWNER}/rules/${name}`,
  enabled: true,
  constraint: UNCONSTRAINED_DESIRED_NODE,
  origins: [{ type: "settings", source: `agentxm:${OWNER}/rules/${name}`, enabled: true }],
});

const workspaceRuleNode = (name: string): DesiredExtensionNode => ({
  type: "rule",
  name,
  identity: { authority: "workspace", fqn: `${OWNER}/rules/${name}` },
  source: "workspace",
  enabled: true,
  constraint: UNCONSTRAINED_DESIRED_NODE,
  origins: [{ type: "settings", source: "workspace", enabled: true }],
});

const packRuleNode = (name: string, pack: string): DesiredExtensionNode => ({
  type: "rule",
  name,
  identity: {
    authority: "registry",
    fqn: `${OWNER}/rules/${name}`,
    registry: {
      sourceName: undefined,
      endpoint: decodeRegistryEndpointSync("https://registry.agentxm.ai"),
    },
  },
  source: `${OWNER}/rules/${name}@^1.0.0`,
  enabled: true,
  constraint: desiredConstraintOf("^1.0.0"),
  origins: [
    {
      type: "pack",
      pack: { authority: "registry", fqn: `${OWNER}/packs/${pack}` },
      manifestPath: `/workspace/agent_extensions/registry.agentxm.ai/${OWNER}/packs/${pack}/pack.json`,
      source: `${OWNER}/rules/${name}`,
      constraint: "^1.0.0",
      enabled: true,
    },
  ],
});

const completeGraph = (nodes: ReadonlyArray<DesiredExtensionNode>): DesiredStateGraph => ({
  packMembership: [],
  nodes,
  mcpSourceClosures: [],
  problems: [],
});

describe("RuleManager graph-derived region projection", () => {
  let baseDir: string;

  beforeEach(() => {
    baseDir = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-rules-projection-"));
  });

  afterEach(() => {
    nodeFs.rmSync(baseDir, { recursive: true, force: true });
  });

  const writeRulePackage = (
    name: string,
    options?: {
      readonly priority?: number;
      readonly body?: string;
    },
  ) => {
    const root = nodePath.join(
      baseDir,
      "agent_extensions",
      "registry.agentxm.ai",
      OWNER,
      "rules",
      name,
    );
    nodeFs.mkdirSync(nodePath.join(root, "src"), { recursive: true });
    nodeFs.writeFileSync(
      nodePath.join(root, "rule.json"),
      JSON.stringify({
        type: "rule",
        owner: OWNER,
        name,
        version: "1.0.0",
        ...(options?.priority === undefined ? {} : { priority: options.priority }),
      }),
    );
    nodeFs.writeFileSync(
      nodePath.join(root, "src", "RULE.md"),
      options?.body ?? `Guidance for ${name}.`,
    );
  };

  const writeAuthoredRulePackage = (name: string) => {
    const root = nodePath.join(baseDir, "rules", name);
    nodeFs.mkdirSync(nodePath.join(root, "src"), { recursive: true });
    nodeFs.writeFileSync(
      nodePath.join(root, "rule.json"),
      JSON.stringify({
        type: "rule",
        owner: OWNER,
        name,
        version: "1.0.0",
      }),
    );
    nodeFs.writeFileSync(nodePath.join(root, "src", "RULE.md"), `Guidance for ${name}.`);
  };

  const makeTestLayer = (args: {
    readonly graph: DesiredStateGraph;
    readonly locked: RulesLockMap;
  }) => {
    const axmDir = nodePath.join(baseDir, ".axm");
    return RuleManagerLive.pipe(
      Layer.provideMerge(WorkspaceCatalogLive),
      Layer.provideMerge(CodingAgentRepositoryLive),
      Layer.provideMerge(NativeWriteAuthorityLive),
      Layer.provideMerge(
        Layer.merge(
          WorkspaceReadTest({
            baseDir,
            runtimeDir: axmDir,
            settings: { owner: decodeHandleSync(OWNER), agents: [], instructionFiles: {} },
            lockfile: { lockfileVersion: 1, skills: {}, rules: args.locked },
            graph: args.graph,
          }),
          AcceptedResolutionWriterTest(),
        ),
      ),
      Layer.provideMerge(MockWorkspaceTransactionScope(axmDir)),
      Layer.provide(Layer.succeed(SourceHostProviders, providersStub)),
      Layer.provideMerge(WorkspaceFileWriteLocksLive),
      Layer.provideMerge(
        Layer.provideMerge(RegistryTransportTest(FetchHttpClient.layer), NativePlatformTest),
      ),
    );
  };

  const instructionsPath = () => nodePath.join(baseDir, "AGENTS.md");
  const readInstructions = () => nodeFs.readFileSync(instructionsPath(), "utf8");
  const markerCount = (content: string, name: string): number =>
    content.split(`Guidance for ${name}.`).length - 1;

  it.effect("renders direct and two-pack contributors exactly once each", () => {
    writeRulePackage("direct-rule", { priority: 10 });
    writeRulePackage("pack-a-rule");
    writeRulePackage("pack-b-rule");
    const layer = makeTestLayer({
      graph: completeGraph([
        settingsRuleNode("direct-rule"),
        packRuleNode("pack-a-rule", "pack-a"),
        packRuleNode("pack-b-rule", "pack-b"),
      ]),
      locked: decodeLockMap({
        "direct-rule": registryLock(baseDir, "direct-rule"),
        "pack-a-rule": registryLock(baseDir, "pack-a-rule"),
        "pack-b-rule": registryLock(baseDir, "pack-b-rule"),
      }),
    });
    return Effect.gen(function* () {
      const manager = yield* RuleManager;
      yield* applyPlannedProjections(manager);
      const content = readInstructions();
      expect(markerCount(content, "direct-rule")).toBe(1);
      expect(markerCount(content, "pack-a-rule")).toBe(1);
      expect(markerCount(content, "pack-b-rule")).toBe(1);
      expect(content).toContain("Guidance for pack-a-rule.");
      expect(content).toContain("Guidance for pack-b-rule.");
      // priority 10 renders before the default-priority pack rules
      expect(content.indexOf("Guidance for direct-rule.")).toBeLessThan(
        content.indexOf("Guidance for pack-a-rule."),
      );
    }).pipe(Effect.provide(layer));
  });

  it.effect("keeps other packs' rules when one pack's contribution leaves the graph", () => {
    writeRulePackage("pack-a-rule");
    writeRulePackage("pack-b-rule");
    const before = makeTestLayer({
      graph: completeGraph([
        packRuleNode("pack-a-rule", "pack-a"),
        packRuleNode("pack-b-rule", "pack-b"),
      ]),
      locked: decodeLockMap({
        "pack-a-rule": registryLock(baseDir, "pack-a-rule"),
        "pack-b-rule": registryLock(baseDir, "pack-b-rule"),
      }),
    });
    const after = makeTestLayer({
      graph: completeGraph([packRuleNode("pack-b-rule", "pack-b")]),
      locked: decodeLockMap({ "pack-b-rule": registryLock(baseDir, "pack-b-rule") }),
    });
    return Effect.gen(function* () {
      const priorAuthority = yield* Effect.gen(function* () {
        const manager = yield* RuleManager;
        yield* applyPlannedProjections(manager);
        return yield* captureAgentOutputAuthority();
      }).pipe(Effect.provide(before));
      expect(markerCount(readInstructions(), "pack-a-rule")).toBe(1);
      yield* Effect.gen(function* () {
        const manager = yield* RuleManager;
        yield* manager
          .projectionPlans({ priorAuthority })
          .pipe(Effect.flatMap(applyProjectionPlans));
      }).pipe(Effect.provide(after));
      const content = readInstructions();
      expect(markerCount(content, "pack-a-rule")).toBe(0);
      expect(markerCount(content, "pack-b-rule")).toBe(1);
    });
  });

  it.effect("refuses to project an acquired package whose tree differs from its lock", () => {
    writeRulePackage("drifted-rule", { body: "Accepted guidance." });
    const layer = makeTestLayer({
      graph: completeGraph([settingsRuleNode("drifted-rule")]),
      locked: decodeLockMap({ "drifted-rule": registryLock(baseDir, "drifted-rule") }),
    });
    return Effect.gen(function* () {
      const manager = yield* RuleManager;
      yield* applyPlannedProjections(manager);
      const acceptedProjection = readInstructions();
      writeRulePackage("drifted-rule", { body: "Unaccepted edit." });
      const error = yield* applyPlannedProjections(manager).pipe(Effect.flip);
      expect(error).toMatchObject({ _tag: "ContributorTreeMismatch" });
      expect(readInstructions()).toBe(acceptedProjection);
    }).pipe(Effect.provide(layer));
  });

  it.effect("refuses to write from an incomplete desired-state graph", () => {
    writeRulePackage("pack-a-rule");
    nodeFs.writeFileSync(instructionsPath(), "# Project\n");
    const layer = makeTestLayer({
      graph: {
        nodes: [packRuleNode("pack-a-rule", "pack-a")],
        mcpSourceClosures: [],
        problems: [
          {
            type: "pack-manifest-unavailable",
            pack: `${OWNER}/packs/pack-a`,
            path: "agent_extensions/registry.agentxm.ai/@acme/packs/pack-a/pack.json",
            reason: "absent",
          },
        ],
        packMembership: [
          {
            settingsName: "pack-a",
            pack: `${OWNER}/packs/pack-a`,
            enabled: true,
            declared: { status: "unknown", reason: "absent" },
            routes: "unknown",
          },
        ],
      },
      locked: decodeLockMap({ "pack-a-rule": registryLock(baseDir, "pack-a-rule") }),
    });
    return Effect.gen(function* () {
      const manager = yield* RuleManager;
      const error = yield* applyPlannedProjections(manager).pipe(Effect.flip);
      expect(error).toMatchObject({ _tag: "DesiredStateIncomplete" });
      expect(readInstructions()).toBe("# Project\n");
    }).pipe(Effect.provide(layer));
  });

  it.effect(
    "projects a symlinked instruction file through its referent and finds it current",
    () => {
      writeAuthoredRulePackage("routed-rule");
      nodeFs.writeFileSync(nodePath.join(baseDir, "original.md"), "# Project\n");
      nodeFs.symlinkSync("original.md", instructionsPath());
      const layer = makeTestLayer({
        graph: completeGraph([workspaceRuleNode("routed-rule")]),
        locked: decodeLockMap({}),
      });
      return Effect.gen(function* () {
        const manager = yield* RuleManager;
        yield* applyPlannedProjections(manager);
        expect(nodeFs.readFileSync(nodePath.join(baseDir, "original.md"), "utf8")).toContain(
          "Guidance for routed-rule.",
        );
        expect(nodeFs.lstatSync(instructionsPath()).isSymbolicLink()).toBe(true);
        // Both the producing call's eager observation and a later one key the
        // recorded row from the link's location and find the region current.
        const current = [
          expect.objectContaining({ path: "AGENTS.md#rules", present: true, current: true }),
        ];
        expect(yield* manager.observedProjectionPlans(undefined, observeObservedPlans)).toEqual(
          current,
        );
        expect(
          yield* manager.projectionPlans().pipe(Effect.flatMap(observeProjectionPlans)),
        ).toEqual(current);
      }).pipe(Effect.provide(layer));
    },
  );

  it.effect(
    "refuses to prepare a Rule whose instruction source links outside the workspace",
    () => {
      writeAuthoredRulePackage("alpha");
      const root = nodePath.join(baseDir, "rules", "alpha");
      const ref: LocalRuleRef = {
        type: "rule",
        refType: "local",
        owner: handle(OWNER),
        name: extensionName("alpha"),
        source: { type: "local", path: root },
        sourcePath: nodePath.join("rules", "alpha"),
        location: pathToFileURL(root).href,
        rule: { name: extensionName("alpha") },
      };
      const outside = nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-rules-outside-"));
      nodeFs.writeFileSync(nodePath.join(outside, "AGENTS.md"), "# Elsewhere\n");
      nodeFs.symlinkSync(nodePath.join(outside, "AGENTS.md"), instructionsPath());
      const layer = makeTestLayer({ graph: completeGraph([]), locked: decodeLockMap({}) });
      return Effect.gen(function* () {
        const manager = yield* RuleManager;
        const failure = yield* manager.prepareProjection([ref]).pipe(Effect.flip);
        expect(failure).toMatchObject({
          _tag: "RuleDefinitionInvalid",
          detail: "Rule instruction source is not writable: AGENTS.md",
        });
        expect(nodeFs.readFileSync(nodePath.join(outside, "AGENTS.md"), "utf8")).toBe(
          "# Elsewhere\n",
        );
      }).pipe(
        Effect.provide(layer),
        Effect.ensuring(
          Effect.sync(() => nodeFs.rmSync(outside, { recursive: true, force: true })),
        ),
      );
    },
  );
});
