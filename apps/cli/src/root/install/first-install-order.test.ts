/**
 * Internal evidence for the executable specification
 * `cli/install/first-install-establishes-minimal-state`: a previewed first
 * install whose project names no coding agent asks for them after the person
 * has chosen what to install, and a cancelled agent question writes nothing.
 * A selection that ends early asking nothing further is specified in
 * `cli/install/first-install-sets-up-the-workspace`.
 */

import * as fs from "node:fs";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { chooseUndetectedAgents, observeFirstInstallAgents } from "../shared/first-use.js";
import { useFirstInstallProject } from "../../test-support/first-install-harness.js";
import { agentKeys } from "../../test-support/scripted-ask.js";
import { makeTestScreen } from "../../test-support/test-screen.js";

describe("first install without detected agents", () => {
  const { writeSource, install } = useFirstInstallProject();

  /** The install as a preview runs it once no agents are known and a question can open. */
  const firstInstall = (source: string, screen: ReturnType<typeof makeTestScreen>) =>
    install(
      source,
      screen,
      Effect.gen(function* () {
        const observed = yield* observeFirstInstallAgents("project");
        if (observed._tag !== "Undetected") return yield* Effect.die("agents were detected");
        return {
          _tag: "Minimal" as const,
          agents: yield* chooseUndetectedAgents(observed.detections),
        };
      }),
    );

  it.effect("asks for agents after the selection and installs for the ones picked", () =>
    Effect.gen(function* () {
      const screen = makeTestScreen({ interactive: true });
      screen.state.script.keys.push(
        ["down", "down", "space", "enter"],
        agentKeys("codex", "project"),
      );

      yield* firstInstall(writeSource(["review", "triage"]), screen);

      expect(screen.state.script.views).toEqual([
        expect.stringContaining("Select skills to install"),
        expect.stringContaining("Which agents should receive review?"),
      ]);
      const settings: unknown = JSON.parse(fs.readFileSync("axm.json", "utf8"));
      expect(settings).toMatchObject({ agents: ["codex"] });
      expect(settings).not.toHaveProperty("instructionFiles");
      expect(JSON.stringify(settings)).toContain("review");
      expect(JSON.stringify(settings)).not.toContain("triage");
    }),
  );

  it.effect("writes nothing when the agent question is cancelled", () =>
    Effect.gen(function* () {
      const screen = makeTestScreen({ interactive: true });
      screen.state.script.keys.push(["down", "down", "space", "enter"], ["escape"]);

      const failure = yield* firstInstall(writeSource(["review", "triage"]), screen).pipe(
        Effect.flip,
      );

      expect(failure).toMatchObject({ _tag: "WorkspaceInitializationCancelled" });
      expect(screen.state.script.views).toEqual([
        expect.stringContaining("Select skills to install"),
        expect.stringContaining("Which agents should receive review?"),
      ]);
      expect(fs.existsSync("axm.json")).toBe(false);
    }),
  );
});
