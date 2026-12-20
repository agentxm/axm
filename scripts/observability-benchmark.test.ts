import { describe, expect, it } from "@effect/vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import { spawn } from "node:child_process";
import { once } from "node:events";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { MachineEventSchema } from "axm.sh/runtime";
import {
  assessObservabilityEvidence,
  ObservabilityBudgetsSchema,
  timingSubjects,
  traceModes,
  type ObservationSample,
  type PreflightCheck,
} from "../benchmarks/observability-contract.js";
import { hostResourceSnapshot, outputDigest } from "../benchmarks/observability-process.js";

const budgets = Schema.decodeUnknownSync(Schema.fromJsonString(ObservabilityBudgetsSchema))(
  fs.readFileSync(new URL("../benchmarks/observability-budgets.json", import.meta.url), "utf8"),
);
const coverage = [
  { command: "list", variant: "default", scenarios: ["list/one"], status: "implemented" },
] as const;
const samples = (repetitions = 5): ObservationSample[] => {
  const values: ObservationSample[] = [];
  for (const warmup of [true, false])
    for (let iteration = 0; iteration < (warmup ? 1 : repetitions); iteration++)
      for (const scheduled of timingSubjects) {
        const subject = scheduled === "baseline" ? "baseline" : "candidate";
        const mode = scheduled === "baseline" ? "disabled" : scheduled;
        const baselineId = ["baseline", warmup, iteration].join("/");
        values.push({
          id: subject === "baseline" ? baselineId : [mode, warmup, iteration].join("/"),
          phase: "timing",
          scenario: "list/one",
          mode,
          warmup,
          iteration,
          subject,
          ...(subject === "candidate" ? { baselineId } : {}),
          durationMs: 100,
          peakRssBytes: 10_000_000,
          exitCode: 0,
          inputDigest: null,
          stdoutDigest: "stdout",
          stderrDigest: "stderr",
          postconditionDigest: null,
          artifacts: "retained",
          oracle: {
            verified: true,
            requestCount: 0,
            requestDigest: "requests",
            evidence: "oracle.json",
          },
          ...(subject !== "candidate" || mode === "disabled"
            ? {}
            : {
                trace: {
                  complete: true,
                  delivery: "not-individually-inspected",
                  periodicMaintenance: null,
                  automaticCacheMaintenance: null,
                  retainedSpanCount: 3,
                  retainedDetailSpanCount: null,
                  summaryGroups: 1,
                  diagnosticShutdownMillis: 10,
                  exportFinalizationMillis: 5,
                  traceId: "1".repeat(32),
                  rootSpanId: "2".repeat(16),
                },
              }),
        });
      }
  return values;
};
const preflight = (): PreflightCheck[] =>
  traceModes.map((mode) => ({
    scenario: "list/one",
    mode,
    comparisonVerified: true,
    ...(mode === "disabled"
      ? {}
      : {
          trace: {
            complete: true,
            delivery: "inspected",
            periodicMaintenance: [],
            automaticCacheMaintenance: [],
            retainedSpanCount: 3,
            retainedDetailSpanCount: 1,
            summaryGroups: 1,
            diagnosticShutdownMillis: 10,
            exportFinalizationMillis: 5,
            traceId: "1".repeat(32),
            rootSpanId: "2".repeat(16),
            workDigest: "work",
          },
        }),
  }));
const assess = (values: ReadonlyArray<ObservationSample>, checks = preflight()) =>
  assessObservabilityEvidence(budgets, coverage, ["list/one"], values, checks);

// Unit facts and schedule from the retained 61-event cold sync-restore baseline.
// Keep the fixture independent of temporary campaign artifacts and wall clocks.
const acquisitionSchedule =
  "S1 S2 S3 S4 P1 P2 P3 P4 R1 R4 S5 R3 R2 S6 S7 P5 P6 P7 R5 R6 S8 R7 S9 S10 P8 P9 P10 R10 R9 R8";
const syncProgress = (schedule: string) => {
  const prefix = [
    { _tag: "OperationStarted", operationId: "operation-1", name: "Sync workspace", mode: "apply" },
    { _tag: "PhaseStarted", phase: "resolution" },
    { _tag: "UnitStarted", unitId: "sync-preflight", label: "workspace sync plan", index: 0 },
    {
      _tag: "UnitResolved",
      unitId: "sync-preflight",
      label: "workspace sync plan",
      index: 0,
      state: "committed",
    },
    { _tag: "PhaseStarted", phase: "planning" },
    {
      _tag: "UnitStarted",
      unitId: "lockfile-reconciliation",
      label: "lockfile reconciliation",
      index: 1,
    },
    {
      _tag: "UnitResolved",
      unitId: "lockfile-reconciliation",
      label: "lockfile reconciliation",
      index: 1,
      state: "committed",
    },
    { _tag: "PhaseStarted", phase: "acquisition" },
  ];
  const acquisition = schedule.split(" ").map((entry) => {
    const number = Number(entry.slice(1));
    const name = `bench-${String(number).padStart(3, "0")}`;
    const unitId = `registry-extract:@acme/skill/${name}`;
    const fields = { unitId, label: `acquiring ${name}`, index: number + 1 };
    switch (entry[0]) {
      case "S":
        return { _tag: "UnitStarted", ...fields };
      case "P":
        return {
          _tag: "UnitProgress",
          unitId,
          done: number === 10 ? 381 : 382,
          total: number === 10 ? 381 : 382,
          unit: "bytes",
          attempt: { n: 1, of: 3 },
        };
      case "R":
        return { _tag: "UnitResolved", ...fields, state: "committed" };
      default:
        throw new Error("Unknown retained progress fixture event.");
    }
  });
  const applied = Array.from({ length: 10 }, (_, index) => {
    const name = `bench-${String(index + 1).padStart(3, "0")}`;
    const fields = {
      unitId: `skill:${name}`,
      label: `${name}; previous source=registry:@acme/skills/${name}; proposed source=registry:@acme/skills/${name}; previous version=1.0.0; proposed version=1.0.0; reason=missing; downgrade=no`,
      index,
      total: 10,
    };
    return [
      { _tag: "UnitStarted", ...fields },
      { _tag: "UnitResolved", ...fields, state: "committed" },
    ];
  }).flat();
  return [
    ...prefix,
    ...acquisition,
    { _tag: "PhaseStarted", phase: "validation" },
    { _tag: "PhaseStarted", phase: "apply" },
    ...applied,
    { _tag: "OperationSettled", outcome: "applied" },
  ].map((event, index) => {
    const entry = Schema.decodeUnknownSync(MachineEventSchema)({
      type: "progress",
      event: { ...event, seq: index + 1, atMs: 1000 + index },
    });
    if (entry.type !== "progress") throw new Error("Expected progress fixture event.");
    return entry;
  });
};
const progressText = (events: ReadonlyArray<unknown>) =>
  events.map((event) => JSON.stringify(event)).join("\n") + "\n";

describe("observability campaign evidence", () => {
  it("rejects changed output and independent wire work even when timings improve", () => {
    const values = samples().map((sample): ObservationSample =>
      sample.subject === "candidate"
        ? {
            ...sample,
            durationMs: 1,
            stdoutDigest: "unexpected-output",
            oracle: { ...sample.oracle, requestDigest: "duplicate-request" },
          }
        : sample,
    );
    const result = assess(values);
    expect(result.passed).toBe(false);
    expect(result.issues.some((issue) => issue.startsWith("Behavior/input mismatch"))).toBe(true);
    expect(result.issues.some((issue) => issue.startsWith("Independent request mismatch"))).toBe(
      true,
    );
  });
});

describe("independent comparison artifacts", () => {
  const privateArgument = "benchmark-private-process-argument";
  it.live("records a real competing process without retaining its private argument", () =>
    Effect.acquireUseRelease(
      Effect.sync(() => {
        const child = spawn(
          process.execPath,
          ["-e", "setInterval(() => {}, 1000)", "--", privateArgument],
          { stdio: "ignore" },
        );
        return { child, exited: once(child, "exit") };
      }),
      ({ child }) =>
        Effect.gen(function* () {
          const observed = yield* hostResourceSnapshot(os.tmpdir());
          expect(observed.processes.some((row) => row.pid === child.pid)).toBe(true);
          expect(JSON.stringify(observed)).not.toContain(privateArgument);
          expect(observed.artifactFilesystem.availableBytes).toBeGreaterThan(0);
        }),
      ({ child, exited }) =>
        Effect.promise(() => {
          child.kill();
          return exited;
        }),
    ).pipe(Effect.provide(NodeServices.layer)),
  );

  it("normalizes only protocol progress timestamps, retaining arbitrary result fields", () => {
    const events = syncProgress(acquisitionSchedule);
    expect(outputDigest(progressText(events), [])).toBe(
      outputDigest(
        progressText(
          events.map((entry) => ({
            ...entry,
            event: { ...entry.event, atMs: entry.event.atMs + 1000 },
          })),
        ),
        [],
      ),
    );
    expect(() =>
      outputDigest('{"type":"progress","event":{"atMs":1,"phase":"apply"}}', []),
    ).toThrow();
    expect(outputDigest('{"ok":true,"result":{"atMs":1}}', [])).not.toBe(
      outputDigest('{"ok":true,"result":{"atMs":2}}', []),
    );
    expect(outputDigest('{"ok":true,"result":{"version":"1"}}', [])).not.toBe(
      outputDigest('{"ok":true,"result":{"version":"2"}}', []),
    );
  });
});
