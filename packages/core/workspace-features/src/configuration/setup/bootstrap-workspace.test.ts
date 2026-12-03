/**
 * Setup re-observes what can change while a person decides whether to
 * approve its plan, and refuses before writing when it did.
 */

import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { makeSetupFixture, WorkspaceInitializationInteractionTest } from "../testing.js";
import { runSetup } from "./test-helpers.js";

/** A lockfile recording one instruction alias AXM wrote earlier. */
const LOCK_WITH_ROWS = `version = 1

[projections.instructions]
contract = 1

[projections.instructions.units."CLAUDE.md"]
gen = "sha256:${"b".repeat(64)}"
output = "sha256:${"a".repeat(64)}"
`;

describe("setup approval window", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "refuses a seed changed during approval without deleting the user's new content",
    () => {
      const fixture = makeSetupFixture({ files: { "CLAUDE.md": "Original instructions\n" } });
      cleanups.push(fixture.cleanup);
      const interaction = WorkspaceInitializationInteractionTest({
        confirmSetupPlan: () =>
          Effect.sync(() => {
            fixture.writeFile("CLAUDE.md", "Edited while deciding\n");
            return true;
          }),
      });
      return fixture
        .provide(
          Effect.gen(function* () {
            yield* runSetup({
              scope: "project",
              nonInteractive: false,
              projectRoot: decodeAbsolutePathSync(fixture.root),
              telemetryEnabled: false,
              agents: ["claude-code"],
            }).pipe(Effect.provide(interaction.layer), Effect.flip);
            expect(fixture.readFile("CLAUDE.md")).toBe("Edited while deciding\n");
            expect(fixture.exists("AGENTS.md")).toBe(false);
            expect(fixture.exists("axm.json")).toBe(false);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest));
    },
  );

  it.effect("refuses a lockfile version changed during approval before writing", () => {
    const fixture = makeSetupFixture({
      files: {
        ".git/HEAD": "ref: refs/heads/main\n",
        "AGENTS.md": "# Team instructions\n",
        "axm.lock": LOCK_WITH_ROWS,
      },
    });
    cleanups.push(fixture.cleanup);
    const newer = "version = 99\n";
    const interaction = WorkspaceInitializationInteractionTest({
      confirmSetupPlan: () =>
        Effect.sync(() => {
          fixture.writeFile("axm.lock", newer);
          return true;
        }),
    });
    return fixture
      .provide(
        Effect.gen(function* () {
          const error = yield* runSetup({
            scope: "project",
            scopeExplicit: true,
            nonInteractive: false,
            projectRoot: decodeAbsolutePathSync(fixture.root),
            telemetryEnabled: false,
            agents: ["claude-code"],
          }).pipe(Effect.provide(interaction.layer), Effect.flip);
          expect(interaction.state.confirmSetupPlanCalls).toHaveLength(1);
          expect(error).toMatchObject({ _tag: "LockfileVersionUnsupported" });
          expect(fixture.exists("axm.json")).toBe(false);
          expect(fixture.exists("CLAUDE.md")).toBe(false);
          expect(fixture.readFile("axm.lock")).toBe(newer);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest));
  });
});
