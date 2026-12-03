import { messages } from "../../test-support/test-screen.js";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import type * as ServiceMap from "effect/Context";
import { afterEach, beforeEach } from "vitest";
import { AgentExecutableResolver } from "@agentxm/workspace-kernel/agent-adapters";
import { workspaceInvariantFactsLive } from "../../test-support/workspace-invariant-facts-live.js";
import { makeWorkspaceHandlerTestContext } from "../../test-support/test-helpers.js";
import {
  managerLifecycleStubs,
  NO_MATERIALIZATION_FACTS,
  writeWorkspaceFiles,
} from "../../test-support/test-stubs.js";
import { handleAgentsAdd } from "./add.js";
import {
  HookManager,
  KnowledgeManager,
  McpServerManager,
  PackManager,
  RuleManager,
  SkillManager,
  SubagentManager,
} from "@agentxm/workspace-kernel/materialization";
import { unobservedProjectionPlans } from "@agentxm/workspace-kernel/projection";
const emptySkillManager = {
  ...managerLifecycleStubs,
  isInstalled: () => Effect.succeed(false),
  materializeInstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
  listMaterializable: () => Effect.succeed([]),
  materializeUninstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
} satisfies ServiceMap.Service.Shape<typeof SkillManager>;

const emptyMcpServerManager = {
  ...managerLifecycleStubs,
  isInstalled: () => Effect.succeed(false),
  materializeInstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
  listMaterializable: () => Effect.succeed([]),
  materializeUninstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
  configuredAgentOutcomes: () => Effect.succeed([]),
  installConnection: () => Effect.die(new Error("not installed in this test")),
} satisfies ServiceMap.Service.Shape<typeof McpServerManager>;

const emptyHookManager = {
  ...managerLifecycleStubs,
  prepareProjection: () => Effect.succeed({ plans: [], agentOutcomes: [], acquisitions: [] }),
  observedPrepareProjection: (_refs, _options, use) =>
    use({ observed: unobservedProjectionPlans([]), agentOutcomes: [], acquisitions: [] }),
  isInstalled: () => Effect.succeed(false),
  materializeInstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
  listMaterializable: () => Effect.succeed([]),
  materializeUninstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
  projectionPlans: () => Effect.succeed([]),
  observedProjectionPlans: (_options, use) => use(unobservedProjectionPlans([])),
} satisfies ServiceMap.Service.Shape<typeof HookManager>;

const emptyRuleManager = {
  ...managerLifecycleStubs,
  prepareProjection: () => Effect.succeed([]),
  observedPrepareProjection: (_refs, _options, use) => use(unobservedProjectionPlans([])),
  regionGeneration: Effect.die(new Error("not adopted in this test")),
  projectionPlans: () => Effect.succeed([]),
  observedProjectionPlans: (_options, use) => use(unobservedProjectionPlans([])),
  isInstalled: () => Effect.succeed(false),
  materializeInstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
  listMaterializable: () => Effect.succeed([]),
  materializeUninstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
} satisfies ServiceMap.Service.Shape<typeof RuleManager>;

const emptySubagentManager = {
  ...managerLifecycleStubs,
  projectionObservation: () =>
    Effect.succeed({ present: false, current: false, agentOutcomes: [] }),
  configuredAgentOutcomesForRef: () => Effect.succeed([]),
  isInstalled: () => Effect.succeed(false),
  materializeInstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
  listMaterializable: () => Effect.succeed([]),
  materializeUninstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
} satisfies ServiceMap.Service.Shape<typeof SubagentManager>;

const emptyKnowledgeManager = {
  ...managerLifecycleStubs,
  prepareProjection: () => Effect.succeed([]),
  observedPrepareProjection: (_refs, _options, use) => use(unobservedProjectionPlans([])),
  regionGeneration: Effect.die(new Error("not adopted in this test")),
  refreshCatalog: () => Effect.void,
  sync: () => Effect.succeed({ changed: false, warnings: [], artifacts: [] }),
  projectionPlans: () => Effect.succeed([]),
  observedProjectionPlans: (_options, use) => use(unobservedProjectionPlans([])),
  isInstalled: () => Effect.succeed(false),
  materializeInstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
  listMaterializable: () => Effect.succeed([]),
  materializeUninstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
} satisfies ServiceMap.Service.Shape<typeof KnowledgeManager>;

const emptyPackManager = {
  ...managerLifecycleStubs,
  isInstalled: () => Effect.succeed(false),
  materializeInstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
  listMaterializable: () => Effect.succeed([]),
  materializeUninstall: () => Effect.succeed(NO_MATERIALIZATION_FACTS),
} satisfies ServiceMap.Service.Shape<typeof PackManager>;

const managersLayer = Layer.mergeAll(
  Layer.succeed(SkillManager, emptySkillManager),
  Layer.succeed(McpServerManager, emptyMcpServerManager),
  Layer.succeed(HookManager, emptyHookManager),
  Layer.succeed(RuleManager, emptyRuleManager),
  Layer.succeed(SubagentManager, emptySubagentManager),
  Layer.succeed(KnowledgeManager, emptyKnowledgeManager),
  Layer.succeed(PackManager, emptyPackManager),
);

describe("agents add.handler", () => {
  let tempDir: string;
  let homeDir: string;
  let originalCwd: string;
  let originalHome: string | undefined;

  beforeEach(() => {
    originalCwd = process.cwd();
    originalHome = process.env["HOME"];
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "agents-add-handler-test-"));
    homeDir = path.join(tempDir, "home");
    fs.mkdirSync(homeDir, { recursive: true });
    process.chdir(tempDir);
    process.env["HOME"] = homeDir;
  });

  afterEach(() => {
    process.chdir(originalCwd);
    if (originalHome === undefined) {
      delete process.env["HOME"];
    } else {
      process.env["HOME"] = originalHome;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  const makeLayers = () => {
    const context = makeWorkspaceHandlerTestContext({ wsOptions: { scope: "user" } });
    const foundation = Layer.mergeAll(
      context.fullLayer,
      Layer.succeed(AgentExecutableResolver, {
        exists: () => Effect.succeed(false),
      }),
    );
    const fullLayer = Layer.provideMerge(
      Layer.provideMerge(workspaceInvariantFactsLive, managersLayer),
      foundation,
    );

    return {
      provide: Effect.provide(fullLayer),
      rendererState: context.rendererState,
    };
  };

  const readConfiguredAgents = (root: string): ReadonlyArray<string> => {
    const projectSettings = path.join(root, "axm.json");
    const settings: { readonly agents?: unknown } = JSON.parse(
      fs.readFileSync(
        fs.existsSync(projectSettings)
          ? projectSettings
          : path.join(root, ".axm", "workspace", "axm.json"),
        "utf8",
      ),
    );
    return Array.isArray(settings.agents)
      ? settings.agents.filter((agent): agent is string => typeof agent === "string")
      : [];
  };

  it.effect("does not auto-add a detected retired agent", () => {
    const { provide, rendererState } = makeLayers();
    writeWorkspaceFiles(path.join(homeDir, ".axm"), { scope: "user", agents: [] });
    fs.mkdirSync(path.join(homeDir, ".codemaker"), { recursive: true });

    return provide(
      Effect.gen(function* () {
        yield* handleAgentsAdd({
          ids: [],
          detected: true,
          force: false,
          preview: false,
        });

        expect(readConfiguredAgents(homeDir)).toEqual([]);
        // The notice proves detection saw the retired agent and declined it.
        expect(messages(rendererState)).toContainEqual(
          expect.objectContaining({ _tag: "warn", message: expect.stringContaining("codemaker") }),
        );
      }),
    );
  });
});
