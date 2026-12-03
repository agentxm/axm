import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";
import { nonInteractiveFlag } from "./cli-flags/index.js";
import { type Ask } from "./screen/index.js";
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

/** What an input question makes of a typed line. */
const inputValidation = (asked: Ask<unknown> | undefined, raw: string) =>
  asked?._tag === "Input" ? asked.validate(raw) : Result.fail("not an input");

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
        return yield* interaction.confirmInstructionSync({ enabled: false });
      }).pipe(Effect.provide(harness.layer));

      expect(enabled).toBe(false);
    }),
  );

  it.effect("opens the source list on the recommended file", () =>
    Effect.gen(function* () {
      const harness = yield* makeHarness;

      const selected = yield* selectSource.pipe(Effect.provide(harness.layer));

      expect(selected).toBe("AGENTS.md");
    }),
  );

  it.effect("refuses a source file name outside the project", () =>
    Effect.gen(function* () {
      const harness = yield* makeHarness;
      harness.script.answers.push(
        { _tag: "Choose", title: "Other…" },
        { _tag: "Input", text: "docs/AGENTS.md" },
      );
      yield* selectSource.pipe(Effect.provide(harness.layer));

      const refusal = (raw: string) =>
        Result.match(inputValidation(harness.script.asks[1], raw), {
          onSuccess: () => undefined,
          onFailure: (problem) => problem,
        });
      expect(refusal("/etc/AGENTS.md")).toBe("Enter a path relative to the project root.");
      expect(refusal("C:\\AGENTS.md")).toBe("Enter a path relative to the project root.");
      expect(refusal("docs/AGENTS.md")).toBeUndefined();
    }),
  );
});
