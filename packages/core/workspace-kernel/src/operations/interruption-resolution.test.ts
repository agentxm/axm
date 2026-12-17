/**
 * The terminal resolution an interrupted operation reports.
 *
 * These cases fix the durable-state story a person reads after pressing
 * Ctrl-C: what settled stays settled, what was in flight is named, and what
 * was never attempted is not confused with either.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";

import { deriveOperationOutcome } from "./operation-resolution.js";
import { resolveInterruption } from "./interruption-resolution.js";

describe("resolveInterruption", () => {
  // The journal records per-unit started and resolved facts. A unit whose run
  // began but whose settlement was not observed is in flight at the stopping
  // point: for a non-rollbackable family its durable effects are unknown —
  // never "not attempted".
  it("C-15: a started unit is never reported as not attempted", () => {
    const resolution = resolveInterruption(
      { replayCommand: "axm sync", mode: "apply", planName: "Sync workspace" },
      Option.some({
        name: "Sync workspace",
        description: Option.none(),
        mode: "apply" as const,
        candidateId: "candidate-1",
        atomicity: { declared: "non-rollbackable" as const, applied: "non-rollbackable" as const },
        plannedUnits: [
          { id: "skill:one", label: "one", state: "ready" as const, proposal: "created" as const },
          { id: "skill:two", label: "two", state: "ready" as const, proposal: "created" as const },
          {
            id: "skill:three",
            label: "three",
            state: "ready" as const,
            proposal: "created" as const,
          },
        ],
        phase: "apply" as const,
        startedUnitIds: ["skill:one", "skill:two"],
        resolved: [
          {
            key: "skill:one",
            proposal: "created" as const,
            label: "one",
            result: {
              result: "success" as const,
              message: "installed",
              artifact: {
                path: ".claude/skills/one",
                scope: "project" as const,
                change: "created" as const,
              },
            },
          },
        ],
        restoresOnFailure: false,
      }),
      "SIGINT",
      [],
    );
    const one = resolution.units.find((unit) => unit.id === "skill:one");
    expect(resolution.units.map((unit) => unit.proposal)).toEqual([
      "created",
      "created",
      "created",
    ]);
    expect(one?.state).toBe("committed");
    expect(one?.disposition).toBe("retained");
    const two = resolution.units.find((unit) => unit.id === "skill:two");
    expect(two?.state).toBe("interrupted");
    expect(two?.disposition).toBe("unknown");
    expect(two?.message ?? "").not.toContain("not attempted");
    const three = resolution.units.find((unit) => unit.id === "skill:three");
    expect(three?.state).toBe("blocked");
    expect(three?.message).toContain("not attempted");
    expect(resolution.interruption).toEqual({ signal: "SIGINT", disposition: "unknown" });
    expect(resolution.atomicity.applied).toBe("non-rollbackable");
    expect(resolution.recovery?.retained).toEqual([".claude/skills/one"]);
    expect(deriveOperationOutcome(resolution)).toBe("interrupted");
  });
});
