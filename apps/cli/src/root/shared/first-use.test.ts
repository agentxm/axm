import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { afterEach, beforeEach } from "vitest";

import { BundledAxmSkillAssetLive } from "../../cli-runtime/index.js";
import { SettingsReader } from "@agentxm/workspace-kernel/workspace-state";

import { agentKeys } from "../../test-support/scripted-ask.js";
import { makeTestScreen } from "../../test-support/test-screen.js";
import { makeCliTestContext } from "../../test-support/test-helpers.js";
import { WorkspaceInitializationInteractionLive } from "../../workspace-initialization-interaction-live.js";
import { observeFirstInstallAgents, setUpFirstUse, withFirstUse } from "./first-use.js";

describe("first use where only the agents are open", () => {
  /**
   * Internal evidence for the executable specification
   * `cli/install/first-install-establishes-minimal-state`: the agent question
   * a previewed first use raises where its project names no coding agent.
   */
  let tempDir: string;
  let originalCwd: string;
  let originalHome: string | undefined;

  beforeEach(() => {
    originalCwd = process.cwd();
    originalHome = process.env["HOME"];
    tempDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "first-use-")));
    const projectDir = path.join(tempDir, "project");
    const userHome = path.join(tempDir, "home");
    fs.mkdirSync(projectDir);
    fs.mkdirSync(userHome);
    process.chdir(projectDir);
    process.env["HOME"] = userHome;
  });

  afterEach(() => {
    process.chdir(originalCwd);
    if (originalHome === undefined) delete process.env["HOME"];
    else process.env["HOME"] = originalHome;
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  const firstInstall = withFirstUse({
    scope: "project",
    agents: [],
    preview: true,
  })(Effect.flatMap(SettingsReader, (settings) => settings.configuredAgents));

  it.effect("asks which agents to configure and installs for the ones picked", () =>
    Effect.gen(function* () {
      const screen = makeTestScreen({ interactive: true });
      screen.state.script.keys.push(agentKeys("codex"));
      const testContext = makeCliTestContext({
        flags: { nonInteractive: false },
        screenLayer: screen.layer,
      });

      const agents = yield* firstInstall.pipe(
        Effect.provide(
          Layer.mergeAll(
            BundledAxmSkillAssetLive,
            Layer.provide(WorkspaceInitializationInteractionLive, screen.layer),
            testContext.baseLayer,
          ),
        ),
      );

      expect(agents).toEqual(["codex"]);
      expect(screen.state.script.views).toEqual([expect.stringContaining("Select agents")]);
    }),
  );

  it.effect("leaves no workspace behind when the question is cancelled", () =>
    Effect.gen(function* () {
      const screen = makeTestScreen({ interactive: true });
      screen.state.script.keys.push(["escape"]);
      const testContext = makeCliTestContext({
        flags: { nonInteractive: false },
        screenLayer: screen.layer,
      });

      const error = yield* firstInstall.pipe(
        Effect.provide(
          Layer.mergeAll(
            BundledAxmSkillAssetLive,
            Layer.provide(WorkspaceInitializationInteractionLive, screen.layer),
            testContext.baseLayer,
          ),
        ),
        Effect.flip,
      );

      expect(error).toMatchObject({ _tag: "WorkspaceInitializationCancelled" });
      expect(fs.existsSync("axm.json")).toBe(false);
    }),
  );
});

describe("first use settings observed after an open question", () => {
  let tempDir: string;
  let projectDir: string;
  let userHome: string;
  let originalCwd: string;
  let originalHome: string | undefined;

  beforeEach(() => {
    originalCwd = process.cwd();
    originalHome = process.env["HOME"];
    tempDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "first-use-settings-")));
    projectDir = path.join(tempDir, "project");
    userHome = path.join(tempDir, "home");
    fs.mkdirSync(projectDir);
    fs.mkdirSync(userHome);
    process.chdir(projectDir);
    process.env["HOME"] = userHome;
  });

  afterEach(() => {
    process.chdir(originalCwd);
    if (originalHome === undefined) delete process.env["HOME"];
    else process.env["HOME"] = originalHome;
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect(
    "probes settings afresh where setup follows a question asked after the observation",
    () =>
      Effect.gen(function* () {
        // A first install observes the scope, then asks what to install before
        // it sets the workspace up. Settings another terminal writes while that
        // question is open are seen: setup decides from its own probe.
        const settingsPath = path.join(projectDir, "axm.json");
        const foreign = `${JSON.stringify({ agents: ["claude-code"], instructionFiles: false })}\n`;
        const screen = makeTestScreen();
        const testContext = makeCliTestContext({ screenLayer: screen.layer });

        const firstUse = yield* Effect.gen(function* () {
          const observed = yield* observeFirstInstallAgents("project");
          expect(observed._tag).not.toBe("Established");
          fs.writeFileSync(settingsPath, foreign);
          return yield* setUpFirstUse({ scope: "project", agents: ["codex"] });
        }).pipe(
          Effect.provide(
            Layer.mergeAll(
              BundledAxmSkillAssetLive,
              Layer.provide(WorkspaceInitializationInteractionLive, screen.layer),
              testContext.baseLayer,
            ),
          ),
        );

        expect(firstUse).toEqual({ _tag: "SetUp" });
        expect(screen.state.script.views).toEqual([]);
        // The settings that appeared complete setup and are left as written.
        expect(fs.readFileSync(settingsPath, "utf8")).toBe(foreign);
      }),
  );
});
