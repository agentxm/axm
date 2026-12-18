import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions";
import { McpSourceKey, DesiredStateReader } from "@agentxm/workspace-kernel/workspace-state";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { WorkspaceFileWriteLocksLive } from "@agentxm/workspace-kernel/settlement/live";
import * as ConfigProvider from "effect/ConfigProvider";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { NativeEntryRemoval } from "@agentxm/workspace-kernel/locations";
import * as Layer from "effect/Layer";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import {
  buildFixture,
  makeRegistryMcpServerLockEntry,
  makeWorkspaceReadModel,
  WorkspaceReadModelTest,
  WorkspaceStateTest,
  type FixtureSpec,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import {
  buildPackRuleContexts,
  buildSkillRuleContexts,
  platformCanonicalLintConfig,
} from "@agentxm/extension-content/lint";
import { collectRenderedFindings, evaluateAllCatalogs } from "../../runner.js";
import { buildLintWorkspace } from "./lint-workspace.js";
import { lintSelectedSubjects } from "../../index.js";

const WORKSPACE_ROOT = "/workspace";
const USER_HOME = "/home/user";

const treeIntegrity = `sha256-tree-v2:${"0".repeat(64)}`;

const baseManifest = {
  owner: "@acme",
  version: "not-semver",
  description: "Fixture extension",
};

const manifestFixtures = {
  skill: {
    ...baseManifest,
    type: "skill",
    name: "bad-skill",
    unexpectedSkillKey: true,
  },
  subagent: {
    ...baseManifest,
    type: "subagent",
    name: "bad-subagent",
    unexpectedSubagentKey: true,
  },
  mcpServer: {
    ...baseManifest,
    type: "mcp-server",
    name: "bad-mcp",
    server: {
      name: "io.github.acme/bad-mcp",
      description: "Bad MCP server",
      version: "1.0.0",
    },
    unexpectedMcpServerKey: true,
  },
  pack: {
    ...baseManifest,
    type: "pack",
    name: "bad-pack",
    dependencies: {},
    packs: {},
  },
};

const settings = {
  defaultRegistry: "test",
  sources: [{ name: "test", type: "registry", location: "https://registry.agentxm.ai" }],
  owner: "@acme",
  skills: { "bad-skill": "@acme/skills/bad-skill@1.0.0" },
  subagents: { "bad-subagent": "@acme/subagents/bad-subagent@1.0.0" },
  mcpServers: { "bad-mcp": { source: "@acme/mcps/bad-mcp@1.0.0" } },
  packs: { "bad-pack": "@acme/packs/bad-pack@1.0.0" },
};

const mcp = makeRegistryMcpServerLockEntry({
  owner: decodeHandleSync("@acme"),
  name: "bad-mcp",
});
const lockfile = {
  lockfileVersion: 1,
  skills: {
    "bad-skill": {
      source: { type: "registry", url: "https://registry.agentxm.ai" },
      identity: { owner: "@acme", name: "bad-skill" },
      resolved: {
        version: "1.0.0",
        integrity: `sha512-${"A".repeat(86)}==`,
        publisherBindingId: "hbnd_test",
      },
      treeIntegrity,
    },
  },
  mcpServers: { [McpSourceKey.fromLockEntry(mcp)]: mcp },
};

const fixture: FixtureSpec = {
  workspaceRoot: WORKSPACE_ROOT,
  userHome: USER_HOME,
  project: {
    settings: { _tag: "valid", contents: settings },
    lockfile: { _tag: "valid", contents: lockfile },
    axmExtensions: {
      "agentxm/@acme/skills/bad-skill/src/SKILL.md":
        "---\nname: bad-skill\ndescription: Bad skill\n---\n",
      "agentxm/@acme/skills/bad-skill/skill.json": {
        _tag: "valid",
        contents: manifestFixtures.skill,
      },
      "agentxm/@acme/subagents/bad-subagent/subagent.json": {
        _tag: "valid",
        contents: manifestFixtures.subagent,
      },
      "agentxm/@acme/subagents/bad-subagent/src/bad-subagent.md": "# Bad subagent\n",
      "registry.agentxm.ai/@acme/mcps/bad-mcp/mcp.json": {
        _tag: "valid",
        contents: manifestFixtures.mcpServer,
      },
      "agentxm/@acme/packs/bad-pack/pack.json": {
        _tag: "valid",
        contents: manifestFixtures.pack,
      },
    },
  },
  user: {
    settings: { _tag: "absent" },
  },
};

const stateFor = (deps: Effect.Success<ReturnType<typeof buildFixture>>) =>
  WorkspaceStateTest({
    scope: "project",
    projectRoot: decodeAbsolutePathSync(deps.workspaceRoot),
    allowUninitialized: true,
  }).pipe(
    Layer.provide(WorkspaceFileWriteLocksLive),
    Layer.provide(
      Layer.mergeAll(
        Layer.succeed(FileSystem.FileSystem, deps.fs),
        Layer.succeed(Path.Path, deps.path),
        ConfigProvider.layer(ConfigProvider.fromUnknown({ AXM_USER_HOME: deps.userHome })),
      ),
    ),
  );

const buildAndEvaluate = (spec: FixtureSpec) =>
  Effect.gen(function* () {
    const deps = yield* buildFixture(spec);
    const desiredState = yield* DesiredStateReader.graph.pipe(Effect.provide(stateFor(deps)));
    const readModel = yield* makeWorkspaceReadModel("project").pipe(
      Effect.provide(WorkspaceReadModelTest(spec)),
    );
    const connections = yield* readModel.mcpServers.connections(desiredState);
    expect(connections.installed).toMatchObject([
      {
        key: { name: "bad-mcp" },
        resolved: { _tag: "Some" },
        actual: [{ origin: { _tag: "canonical-axm-mcp-server" } }],
      },
    ]);
    const lintWorkspace = yield* buildLintWorkspace({
      desiredState,
      readModel,
      nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
      platform: { fs: deps.fs, path: deps.path },
      workspaceRoot: deps.workspaceRoot,
      userHome: deps.userHome,
      scope: "project",
    });
    const evaluations = yield* evaluateAllCatalogs({
      view: "filesystem",
      contexts: {
        skill: buildSkillRuleContexts(lintWorkspace.view),
        pack: buildPackRuleContexts(lintWorkspace.view),
        subagent: lintWorkspace.view.subagentContexts,
        "mcp-server": lintWorkspace.view.mcpServerContexts,
        hook: lintWorkspace.view.hookContexts,
        rule: lintWorkspace.view.ruleContexts,
        knowledge: lintWorkspace.view.knowledgeContexts,
        workspace: [lintWorkspace.rule],
      },
      config: platformCanonicalLintConfig,
    });
    return collectRenderedFindings(evaluations);
  });

const noNativeRemoval = Layer.succeed(NativeEntryRemoval, {
  unlink: () => Effect.die("Native removal must not escape the in-memory read model"),
  removeEmptyDirectory: () => Effect.die("Native removal must not escape the in-memory read model"),
});

it.layer(noNativeRemoval)("buildLintWorkspace manifest JSON population", (it) => {
  it.effect("evaluates selected package catalogs", () =>
    Effect.gen(function* () {
      const deps = yield* buildFixture(fixture);
      const result = yield* lintSelectedSubjects({
        nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
        platform: { fs: deps.fs, path: deps.path },
        workspaceRoot: deps.workspaceRoot,
        userHome: deps.userHome,
        scope: "project",
        subjects: [
          { type: "skill", name: "bad-skill" },
          { type: "pack", name: "bad-pack" },
        ],
      }).pipe(Effect.provide(stateFor(deps)));
      expect(result.findings.some(({ ruleId }) => ruleId === "skill/manifest-schema-valid")).toBe(
        true,
      );
    }),
  );

  it.effect("validates acquired AXM manifests without imposing content conformance", () =>
    Effect.gen(function* () {
      const rendered = yield* buildAndEvaluate(fixture);
      const ruleIds = rendered.map((finding) => finding.finding.ruleId);

      expect(ruleIds).toContain("skill/manifest-schema-valid");
      expect(ruleIds).toContain("skill/manifest-keys-recognized");
      expect(ruleIds).toContain("subagent/manifest-schema-valid");
      expect(ruleIds).toContain("subagent/manifest-keys-recognized");
      expect(ruleIds).toContain("mcp-server/manifest-schema-valid");
      expect(ruleIds).toContain("mcp-server/manifest-keys-recognized");
      expect(ruleIds).toContain("pack/manifest-schema-valid");
      expect(ruleIds).toContain("pack/manifest-keys-recognized");
    }),
  );
});
