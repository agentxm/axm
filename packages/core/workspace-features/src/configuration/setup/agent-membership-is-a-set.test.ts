import * as Effect from "effect/Effect";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";

import { makeSetupFixture, runSetup, type SetupFixture } from "./test-helpers.js";

const readSettings = (fixture: SetupFixture): unknown => JSON.parse(fixture.readFile("axm.json"));

describe("Coding-agent membership", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  const request = (fixture: SetupFixture, over: Record<string, unknown> = {}) => ({
    scope: "project" as const,
    scopeExplicit: true,
    nonInteractive: false,
    projectRoot: decodeAbsolutePathSync(fixture.root),
    telemetryEnabled: false,
    ...over,
  });

  it.effect("offers each agent once when detection and suggestion name the same agent", () => {
    // Workstation evidence with no project evidence is the case that makes the
    // sources overlap: the agent is detected on the workstation and is also
    // suggested to the empty project from that workstation evidence.
    const fixture = makeSetupFixture({
      selectAgents: ["claude-code"],
      installedExecutables: ["claude"],
    });
    cleanups.push(fixture.cleanup);

    return fixture
      .provide(
        Effect.gen(function* () {
          yield* runSetup(request(fixture));

          const offer = fixture.promptState().selectAgentsCalls[0];
          expect(offer?.userDetectedIds).toContain("claude-code");
          expect(offer?.suggestedIds).toEqual([]);
          const offered = offer?.allAgents.map((agent) => agent.id) ?? [];
          expect(offered.filter((id) => id === "claude-code")).toEqual(["claude-code"]);
          expect(offered).toHaveLength(new Set(offered).size);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest));
  });

  it.effect("records a repeated request once", () => {
    const fixture = makeSetupFixture();
    cleanups.push(fixture.cleanup);

    return fixture
      .provide(
        Effect.gen(function* () {
          const settled = yield* runSetup(
            request(fixture, {
              agents: ["claude-code", "claude-code"],
              yes: true,
              nonInteractive: true,
            }),
          );

          expect(readSettings(fixture)).toMatchObject({ agents: ["claude-code"] });
          expect(settled).toMatchObject({
            outcome: {
              status: "initialized",
              agents: [{ id: "claude-code", name: "Claude Code" }],
            },
          });
        }),
      )
      .pipe(Effect.provide(NativePlatformTest));
  });
});
