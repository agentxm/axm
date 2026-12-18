import { describe, expect, it } from "vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import { initialProgress, reduceProgress } from "../../../screen/progress.js";
import { timedRecordings } from "./timed-operations.js";

export const specification = defineSpecification({
  requirement: "tooling/terminal-progress-scenarios",
  title: "The terminal lab reproduces fast, slow, interrupted and overlapping work",
  statement:
    "The terminal lab shall provide replayable operation timelines for fast success, delayed startup, work without a known total, measured progress, a stall followed by recovery, a successful retry, workspace contention and concurrent work with partial failure.",
  class: "functional",
  role: "supporting",
  goals: ["dependable-change-process"],
  boundary: "memory",
  boundaryRationale:
    "The screen folds synthetic lifecycle events at selected times. These examples establish the work available to the renderer, independent of terminal timing and network behavior.",
  methods: ["example"],
  derivedFrom: ["cli/activity-reports-observed-work"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const at = (name: keyof typeof timedRecordings, ms: number) =>
  timedRecordings[name].filter((event) => event.atMs <= ms).reduce(reduceProgress, initialProgress);

describe("Timed terminal examples at normal speed", () => {
  it("distinguishes a fast result, a delayed first item and a long phase without a total", () => {
    expect(at("fast-success", 300).settled?.outcome).toBe("completed");
    expect(at("slow-startup", 4_999).units).toHaveLength(0);
    expect(at("slow-startup", 5_000).units[0]?.status).toBe("running");
    expect(at("unknown-duration", 19_999)).toMatchObject({ phase: "validation", units: [] });
    expect(at("unknown-duration", 19_999).settled).toBeUndefined();
    expect(at("unknown-duration", 20_000).settled?.outcome).toBe("completed");
  });

  it("distinguishes a steady download from a 15 second pause at 60 percent", () => {
    const measured = timedRecordings["measurable-progress"].filter(
      (e) => e._tag === "UnitProgress",
    );
    expect(measured.map((event) => event.atMs)).toEqual(
      Array.from({ length: 30 }, (_, index) => (index + 1) * 1_000),
    );
    expect(at("measurable-progress", 15_000).units[0]?.measure).toMatchObject({
      done: 5_000_000,
      total: 10_000_000,
    });
    const paused = at("stalled-work", 1_200);
    expect(paused.units[0]?.measure).toMatchObject({ done: 6_000_000, total: 10_000_000 });
    expect(at("stalled-work", 16_199)).toEqual(paused);
    expect(at("stalled-work", 16_200).units[0]?.measure?.done).toBeGreaterThan(6_000_000);
  });

  it("ends the timeout before restarting the same download on attempt two", () => {
    const waiting = at("retry", 2_000);
    expect(waiting.waiting[0]?.blockingClass).toBe("external-blocked");
    expect(waiting.units[0]?.attempt?.n).toBe(1);
    expect(at("retry", 5_000)).toMatchObject({
      waiting: [],
      units: [{ id: waiting.units[0]?.id, attempt: { n: 2 }, measure: { done: 0 } }],
    });
    expect(at("retry", 6_000).settled?.outcome).toBe("completed");
  });

  it("starts installation only once the workspace is released", () => {
    expect(at("contention", 8_199)).toMatchObject({
      waiting: [{ blockingClass: "resource-conflict" }],
      units: [],
    });
    expect(at("contention", 8_200)).toMatchObject({ waiting: [], units: [{ status: "running" }] });
  });

  it("keeps other work running across a failure and settles partially", () => {
    expect(
      at("partial-failure", 500).units.filter((unit) => unit.status === "running"),
    ).toHaveLength(3);
    expect(at("partial-failure", 3_000).units.map((unit) => unit.status)).toEqual([
      "committed",
      "failed",
      "running",
    ]);
    expect(at("partial-failure", 5_000).settled?.outcome).toBe("partial");
  });
});
