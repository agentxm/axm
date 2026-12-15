import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";
import { nonInteractiveFlag } from "./cli-flags/index.js";

import { makeTestScreen } from "./test-support/test-screen.js";
import { WorkspaceInitializationInteraction } from "@agentxm/workspace-features/configuration";
import { WorkspaceInitializationInteractionLive } from "./workspace-initialization-interaction-live.js";

const makeHarness = Effect.sync(() => {
  const renderer = makeTestScreen();
  const layer = Layer.mergeAll(
    renderer.layer,
    Layer.succeed(nonInteractiveFlag, Option.some(false)),
    WorkspaceInitializationInteractionLive.pipe(Layer.provide(renderer.layer)),
  );
  return { layer, script: renderer.state.script };
});

const selectAgents = (options: {
  readonly projectDetectedIds?: ReadonlyArray<string>;
  readonly configuredIds?: ReadonlyArray<string>;
}) =>
  Effect.gen(function* () {
    const interaction = yield* WorkspaceInitializationInteraction;
    return yield* interaction.selectAgents({
      allAgents: [AGENT_DESCRIPTORS["claude-code"], AGENT_DESCRIPTORS["codex"]],
      detectedIds: options.projectDetectedIds ?? [],
      projectDetectedIds: options.projectDetectedIds ?? [],
      userDetectedIds: [],
      suggestedIds: options.projectDetectedIds ?? [],
      configuredIds: options.configuredIds ?? [],
    });
  });

const selectSource = Effect.gen(function* () {
  const interaction = yield* WorkspaceInitializationInteraction;
  return yield* interaction.selectInstructionSource({
    defaultFileName: "AGENTS.md",
    choices: [
      { fileName: "AGENTS.md", exists: true, lines: 12 },
      { fileName: "CLAUDE.md", exists: true, lines: 84 },
      { fileName: "GEMINI.md", exists: false, lines: 0 },
    ],
  });
});

describe("WorkspaceInitializationInteractionLive", () => {
  it.effect(
    "shows the historical Cursor name and returns only the selected Grok Build target",
    () =>
      Effect.gen(function* () {
        const harness = yield* makeHarness;
        const selected = yield* Effect.gen(function* () {
          const interaction = yield* WorkspaceInitializationInteraction;
          return yield* interaction.selectAgents({
            allAgents: [AGENT_DESCRIPTORS.cursor, AGENT_DESCRIPTORS["grok-cli"]],
            detectedIds: ["grok-cli"],
            projectDetectedIds: [],
            userDetectedIds: ["grok-cli"],
            suggestedIds: [],
            configuredIds: ["cursor"],
          });
        }).pipe(Effect.provide(harness.layer));
        expect(harness.script.views[0]).toContain("Grok Build Desktop (formerly Cursor)");
        expect(harness.script.views[0]).toContain("Grok Build CLI");
        expect(selected).toEqual(["cursor"]);
      }),
  );

  it.effect("preselects configured setup agents", () =>
    Effect.gen(function* () {
      const harness = yield* makeHarness;

      const selected = yield* selectAgents({ configuredIds: ["codex"] }).pipe(
        Effect.provide(harness.layer),
      );

      expect(selected).toEqual(["codex"]);
    }),
  );

  it.effect("leaves instruction syncing off by default where syncing is off", () =>
    Effect.gen(function* () {
      const harness = yield* makeHarness;

      const enabled = yield* Effect.gen(function* () {
        const interaction = yield* WorkspaceInitializationInteraction;
        return yield* interaction.confirmInstructionSync({
          enabled: false,
          defaultFileName: "AGENTS.md",
          targetFiles: ["CLAUDE.md"],
        });
      }).pipe(Effect.provide(harness.layer));

      expect(enabled).toBe(false);
    }),
  );

  it.effect("opens the source list on the recommended file", () =>
    Effect.gen(function* () {
      const harness = yield* makeHarness;

      const selected = yield* selectSource.pipe(Effect.provide(harness.layer));

      expect(selected).toBe("AGENTS.md");
      expect(harness.script.views[0]).toContain("CLAUDE.md  84 lines");
      expect(harness.script.views[0]).toContain("GEMINI.md  new");
    }),
  );

  it.effect("refuses a source file name outside the project", () =>
    Effect.gen(function* () {
      const harness = yield* makeHarness;
      for (const invalid of ["/etc/AGENTS.md", "C:\\AGENTS.md"]) {
        harness.script.keys.push(["up", "enter"], [...invalid, "enter", "escape"]);
        expect(yield* selectSource.pipe(Effect.provide(harness.layer), Effect.flip)).toMatchObject({
          _tag: "WorkspaceInitializationCancelled",
        });
        expect(harness.script.views.at(-1)).toContain("Enter a path relative to the project root.");
      }
      harness.script.keys.push(["up", "enter"], [..."docs/AGENTS.md", "enter"]);
      expect(yield* selectSource.pipe(Effect.provide(harness.layer))).toBe("docs/AGENTS.md");
    }),
  );
});
