import { WorkspaceFileWriteLocksLive } from "@agentxm/workspace-kernel/settlement/live";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { afterEach, beforeEach } from "vitest";
import { TestFlagsLayer } from "../../cli-flags/index.js";
import { makeTestScreen } from "../../test-support/test-screen.js";
import { AgentExecutableResolver } from "@agentxm/workspace-kernel/agent-adapters";
import { WorkspaceLayerTest } from "@agentxm/workspace-kernel/workspace-state/testing";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { handleAgentsList } from "./list.js";
import { writeWorkspaceFiles } from "../../test-support/test-stubs.js";

const initWorkspace = (axmDir: string, agents: ReadonlyArray<string>) => {
  writeWorkspaceFiles(axmDir, { agents });
};

describe("agents list.handler", () => {
  let tempDir: string;
  let homeDir: string;
  let originalCwd: string;
  let originalHome: string | undefined;

  beforeEach(() => {
    originalCwd = process.cwd();
    originalHome = process.env["HOME"];
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "agents-list-handler-test-"));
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
    const renderer = makeTestScreen();
    const baseLayer = Layer.mergeAll(
      Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest),
      renderer.layer,
      TestFlagsLayer(),
      Layer.succeed(AgentExecutableResolver, {
        exists: () => Effect.succeed(false),
      }),
    );
    const wsLayer = Layer.provide(
      WorkspaceLayerTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(tempDir),
      }),
      baseLayer,
    );
    const fullLayer = Layer.mergeAll(baseLayer, wsLayer);

    return {
      provide: <A, E, R>(effect: Effect.Effect<A, E, R>) => effect.pipe(Effect.provide(fullLayer)),
      rendererState: renderer.state,
    };
  };

  // The empty inventory itself is specified beside listConfiguredAgents; the
  // setup guidance it carries is rendering, observed here.
  it.effect("offers setup guidance for an empty inventory", () => {
    const { provide, rendererState } = makeLayers();
    initWorkspace(path.join(tempDir, ".axm"), []);

    return provide(
      Effect.gen(function* () {
        yield* handleAgentsList({ detected: false, available: false });

        expect(rendererState.suggestions).toEqual([
          { description: "Set up AXM in this workspace", cmd: "axm setup" },
        ]);
      }),
    );
  });
});
