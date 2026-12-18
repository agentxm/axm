import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Latch from "effect/Latch";
import * as Layer from "effect/Layer";
import * as Stdio from "effect/Stdio";
import * as TestClock from "effect/testing/TestClock";
import { observeOperation, Output, outputState } from "./output.js";
import { makeTestOutputStreams, outputSink } from "./streams.js";
import { defineSpecification } from "@agentxm/specification-metadata";
import {
  makeOperationLifecycle,
  operationPresentation,
  type OperationEvent,
} from "@agentxm/workspace-kernel/operations";
import { initialProgress, reduceProgress, type ProgressState } from "./progress.js";
import { progressActivity, progressTransitionDoc } from "./progress-view.js";
import { paintText } from "./paint-text.js";

export const specification = defineSpecification({
  requirement: "cli/activity-reports-observed-work",
  title: "Activity describes observed work without inventing progress",
  statement:
    "AXM shall describe observed work, waits, retries and exceptions promptly, count only coherent groups without implying durable changes, and limit timed activity to slow work on eligible human terminals with bounded samples, at most one elapsed reminder per unmeasured task, comparisons only within an uninterrupted measurement and attempt, priority for questions and waits, and completed delivery before the result.",
  class: "human-factors",
  role: "experience",
  goals: ["actionable-diagnostics"],
  methods: ["example"],
  derivedFrom: [
    "cli/long-running-operations-emit-lifecycle-events",
    "cli/retried-work-names-the-attempt-in-flight",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const start: ReadonlyArray<OperationEvent> = [
  {
    _tag: "OperationStarted",
    operationId: "check",
    name: "Update workspace",
    mode: "apply",
    seq: 1,
    atMs: 0,
  },
  { _tag: "PhaseStarted", phase: "acquisition", seq: 2, atMs: 1 },
  {
    _tag: "UnitStarted",
    unitId: "download-a",
    label: "review",
    index: 0,
    total: 2,
    seq: 3,
    atMs: 2,
  },
];
const paint = (state: ProgressState) =>
  paintText(progressActivity(state, 1000), {
    colors: false,
    width: "unbounded",
  }).join("\n");

describe("truthful operation activity", () => {
  it("describes an update check without promising updates for other commands", () => {
    const state: ProgressState = {
      ...initialProgress,
      operation: { id: "a", mode: "preview", name: "Workspace" },
      phase: "resolution",
    };
    const update = operationPresentation({
      imperative: "update",
      past: "Updated",
      gerund: "Updating",
    });
    const activity = progressActivity(state, 1500, update);
    expect(paintText(activity, { colors: false, width: 80 }).join(" ")).toContain(
      "Checking for updates",
    );
    expect(paint(state)).toContain("Checking sources");
    const end = progressTransitionDoc(
      state,
      { ...state, phase: "planning" },
      { detailed: true, presentation: update },
    );
    expect(paintText(end, { colors: false, width: 80 }).join(" ")).toContain(
      "Finished checking for updates",
    );
  });

  it("keeps the current activity ahead of an operation name in a narrow pane", () => {
    const state = start.reduce(reduceProgress, initialProgress);
    const size = { columns: 19, rows: 2 };
    const doc = progressActivity(state, 1000);
    const lines = paintText(doc, { width: size.columns, colors: false });
    expect(lines[0]).toContain("Fetching");
  });

  it("counts completed downloads as work, without claiming installation", () => {
    let state = start.reduce(reduceProgress, initialProgress);
    expect(paint(state)).not.toContain("0 of 2");
    expect(paint(state)).toContain("Fetching review");
    state = reduceProgress(state, {
      _tag: "UnitResolved",
      unitId: "download-a",
      label: "review",
      index: 0,
      total: 2,
      state: "committed",
      seq: 4,
      atMs: 50,
    });
    expect(paint(state)).toContain("1 of 2 finished");
    expect(paint(state)).not.toMatch(/installed|published|100%/u);
    state = reduceProgress(state, {
      _tag: "UnitStarted",
      unitId: "unrelated",
      label: "Another collector",
      index: 0,
      total: 7,
      seq: 5,
      atMs: 60,
    });
    expect(paint(state)).not.toContain(" of ");
    state = reduceProgress(state, {
      _tag: "PhaseStarted",
      phase: "verification",
      seq: 6,
      atMs: 61,
    });
    expect(paint(state)).toContain("Verifying agent output");
    expect(paint(state)).not.toContain(" of ");
  });

  it("reports known waiting conditions and failure before advancing the phase", () => {
    let state = start.reduce(reduceProgress, initialProgress);
    state = reduceProgress(state, {
      _tag: "Waiting",
      blockingClass: "resource-conflict",
      subject: "workspace",
      detail: "Another axm process owns the workspace",
      seq: 4,
      atMs: 4,
    });
    expect(paint(state)).toContain("Another axm process owns the workspace");
    const failed = reduceProgress(state, {
      _tag: "UnitResolved",
      unitId: "download-a",
      label: "review",
      index: 0,
      total: 2,
      state: "failed",
      failure: { category: "network", detail: "Archive unavailable" },
      seq: 5,
      atMs: 5,
    });
    expect(
      paintText(progressTransitionDoc(state, failed), { colors: false, width: "unbounded" }).join(
        "\n",
      ),
    ).toContain("Archive unavailable");
    const next = reduceProgress(failed, {
      _tag: "PhaseStarted",
      phase: "verification",
      seq: 6,
      atMs: 6,
    });
    expect(
      paintText(progressTransitionDoc(failed, next, { detailed: true }), {
        colors: false,
        width: "unbounded",
      }).join("\n"),
    ).toContain("1 unfinished");
  });

  for (const detailed of [false, true]) {
    it(`keeps transcript volume independent of measurement frequency (detailed=${detailed})`, () => {
      const narrate = (ticks: number) => {
        let state = initialProgress;
        const lines: Array<string> = [];
        const accept = (event: OperationEvent) => {
          const next = reduceProgress(state, event);
          lines.push(
            ...paintText(progressTransitionDoc(state, next, { detailed }), {
              colors: false,
              width: "unbounded",
            }),
          );
          state = next;
        };
        for (const event of start) accept(event);
        for (let tick = 0; tick < ticks; tick += 1)
          accept({
            _tag: "UnitProgress",
            unitId: "download-a",
            done: tick,
            unit: "bytes",
            seq: tick + 4,
            atMs: tick + 4,
          });
        accept({
          _tag: "UnitResolved",
          unitId: "download-a",
          label: "review",
          index: 0,
          total: 2,
          state: "committed",
          seq: ticks + 5,
          atMs: ticks + 5,
        });
        accept({ _tag: "PhaseStarted", phase: "verification", seq: ticks + 6, atMs: ticks + 6 });
        return lines.join("\n");
      };
      expect(narrate(10_000)).toBe(narrate(1));
      expect(narrate(1).includes("Finished fetching content")).toBe(detailed);
      if (!detailed) expect(narrate(1)).toBe("");
      expect(narrate(1)).not.toContain("Finished Download review skill");
      if (detailed) expect(narrate(1)).toContain("1 item");
    });
  }
});

const observeDownload = Effect.fnUntraced(function* (
  options: {
    readonly quiet?: boolean;
    readonly tty?: boolean;
    readonly hold?: Latch.Latch;
  } = {},
) {
  const streams = makeTestOutputStreams({ stderrIsTTY: options.tty ?? true, columns: 40 });
  const output = yield* Output.pipe(
    Effect.provide(Layer.provide(outputState({ quiet: options.quiet ?? false }), streams.layer)),
  );
  const hold = options.hold;
  const screen =
    hold === undefined
      ? output
      : {
          ...output,
          stdio: Stdio.make({
            ...output.stdio,
            stderr: () =>
              outputSink((text) =>
                hold.await.pipe(
                  Effect.andThen(
                    Effect.sync(() => {
                      streams.state.stderr.push(text);
                    }),
                  ),
                ),
              ),
          }),
        };
  const lifecycle = yield* makeOperationLifecycle({ name: "Install skill", mode: "apply" });
  yield* observeOperation(screen, lifecycle);
  for (const event of start) yield* lifecycle.publish((seq, atMs) => ({ ...event, seq, atMs }));
  const report = (done: number, total = 502, attempt?: number) =>
    lifecycle.publish((seq, atMs) => ({
      _tag: "UnitProgress",
      unitId: "download-a",
      unit: "bytes",
      done,
      total,
      seq,
      atMs,
      ...(attempt === undefined ? {} : { attempt: { n: attempt, of: 3 } }),
    }));
  return { screen, lifecycle, report, lines: streams.state.stderr };
});

describe("Bounded activity in a terminal", () => {
  it.effect("distinguishes steady work, an unchanged amount and renewed movement once", () =>
    Effect.gen(function* () {
      const { report, lines, lifecycle } = yield* observeDownload();
      yield* report(100);
      yield* TestClock.adjust(1499);
      expect(lines).toEqual([]);
      yield* TestClock.adjust(1);
      expect(lines[0]).toContain("100 / 502 B");
      yield* report(301);
      yield* TestClock.adjust(3000);
      expect(lines[1]).toContain("301 / 502 B");
      yield* TestClock.adjust(12000);
      expect(lines[2]).toContain("Still at 301 / 502 B");
      yield* report(351);
      yield* report(401);
      yield* TestClock.adjust(100);
      expect(lines[3]).toMatch(/Moving again\s+351 \/ 502 B/u);
      yield* lifecycle.settle("completed");
      yield* lifecycle.drained.await;
      yield* TestClock.adjust("1 minute");
      expect(lines).toHaveLength(4);
    }).pipe(Effect.scoped),
  );

  it.effect("announces retries once and compares only new reports from the same attempt", () =>
    Effect.gen(function* () {
      const { report, lines } = yield* observeDownload();
      yield* report(100, 502, 1);
      yield* TestClock.adjust(1500);
      yield* report(0, 502, 2);
      yield* report(100, 502, 2);
      yield* TestClock.adjust(3000);
      expect(lines.join("")).not.toContain("Still at");
      expect(lines[2]).toContain("100 / 502 B");
      yield* TestClock.adjust(6000);
      expect(lines[3]).toContain("Still at 100 / 502 B");
      yield* report(0, 502, 3);
      yield* report(200, 502, 3);
      yield* TestClock.adjust(12000);
      expect(lines.join("")).not.toContain("Moving again");
      expect(lines.join("").match(/retry 2 of 3/gu)).toHaveLength(1);
      expect(lines.at(-1)).toContain("200 / 502 B");
    }).pipe(Effect.scoped),
  );

  it.effect("does not round an incomplete download up to the reported total", () =>
    Effect.gen(function* () {
      const { report, lines } = yield* observeDownload();
      yield* report(1_999_999, 2_000_000);
      yield* TestClock.adjust(1500);
      expect(lines[0]).toContain("1999999 / 2000000 B");
    }).pipe(Effect.scoped),
  );

  it.effect("leaves a fast result alone and yields every check to a question", () =>
    Effect.gen(function* () {
      const fast = yield* observeDownload();
      yield* TestClock.adjust(300);
      yield* fast.lifecycle.settle("completed");
      yield* fast.lifecycle.drained.await;
      const { screen, lines } = yield* observeDownload();
      yield* screen.diagnostic.withPermit(TestClock.adjust("1 minute"));
      yield* TestClock.adjust("1 minute");
      expect(fast.lines).toEqual([]);
      expect(lines).toEqual([]);
    }).pipe(Effect.scoped),
  );

  it.effect("offers one later reminder without a total or a made-up estimate", () =>
    Effect.gen(function* () {
      const { lines } = yield* observeDownload();
      yield* TestClock.adjust(10_499);
      expect(lines).toHaveLength(1);
      yield* TestClock.adjust("1 minute");
      expect(lines).toHaveLength(2);
      expect(lines[1]).toContain("10.5s elapsed");
    }).pipe(Effect.scoped),
  );

  it.effect("drops comparisons across a wait or changed total and never echoes the wait", () =>
    Effect.gen(function* () {
      const { lines, report, lifecycle } = yield* observeDownload();
      yield* report(100);
      yield* TestClock.adjust(1500);
      yield* lifecycle.publish((seq, atMs) => ({
        _tag: "Waiting",
        blockingClass: "resource-conflict",
        subject: "lock",
        detail: "axm sync (pid 1)",
        seq,
        atMs,
      }));
      yield* TestClock.adjust(3000);
      yield* lifecycle.publish((seq, atMs) => ({ _tag: "WaitEnded", subject: "lock", seq, atMs }));
      yield* TestClock.adjust(6000);
      yield* report(100, 900);
      yield* TestClock.adjust(12000);
      expect(lines.join("")).not.toMatch(/Still at|Moving again|Wait ended/u);
      expect(lines.join("").match(/pid 1/gu)).toHaveLength(1);
      expect(lines.at(-1)).toContain("100 / 900 B");
    }).pipe(Effect.scoped),
  );

  it.effect("keeps periodic lines out of pipes and quiet output", () =>
    Effect.gen(function* () {
      const pipe = yield* observeDownload({ tty: false });
      const quiet = yield* observeDownload({ quiet: true });
      yield* TestClock.adjust("1 minute");
      expect(pipe.lines).toEqual([]);
      expect(quiet.lines).toEqual([]);
    }).pipe(Effect.scoped),
  );

  it.effect(
    "waits for an in-flight diagnostic to be acknowledged before releasing the result",
    () =>
      Effect.gen(function* () {
        const hold = yield* Latch.make(false);
        const { lifecycle, lines } = yield* observeDownload({ hold });
        yield* TestClock.adjust(1500);
        yield* lifecycle.settle("completed");
        yield* TestClock.adjust(100);
        expect(lifecycle.drained.isOpen()).toBe(false);
        expect(lines).toEqual([]);
        yield* hold.open;
        yield* lifecycle.drained.await;
        expect(lines).toHaveLength(1);
      }).pipe(Effect.scoped),
  );
});
