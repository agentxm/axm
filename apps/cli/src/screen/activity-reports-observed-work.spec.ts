import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Latch from "effect/Latch";
import * as Layer from "effect/Layer";
import * as Stdio from "effect/Stdio";
import * as TestClock from "effect/testing/TestClock";
import { observeOperation, Output, outputState } from "./output.js";
import { checkDelivery, makeTestOutputStreams, outputSink, OutputWriteFailed } from "./streams.js";
import { defineSpecification } from "@agentxm/specification-metadata";
import {
  CurrentOperationUnit,
  makeOperationLifecycle,
  makeThrottledUnitProgress,
  observeSourceWork,
  OperationLifecycle,
  operationPresentation,
  type OperationEvent,
} from "@agentxm/workspace-kernel/operations";
import { initialProgress, reduceProgress, type ProgressState } from "./progress.js";
import { asciiGlyphs, unicodeGlyphs } from "./glyphs.js";
import { displayWidth } from "./width.js";
import { liveActivity, progressActivity, progressTransitionDoc } from "./progress-view.js";
import { paintText } from "./paint-text.js";

export const specification = defineSpecification({
  requirement: "cli/activity-reports-observed-work",
  title: "Activity describes observed work without inventing progress",
  statement:
    "AXM shall describe observed work, waits, retries and exceptions promptly, show actual Registry, Git and HTTP work during update, install and sync resolution and acquisition with throttled file counts when known, name a sole active child or count concurrent tasks, count only coherent groups without implying durable changes, and limit timed activity to slow work on eligible human terminals with bounded static samples or one transient line starting at 500 ms and redrawn at most eight times per second, at most one elapsed reminder per unmeasured task, comparisons only within an uninterrupted measurement and attempt, priority for questions and waits, and completed delivery before the result.",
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
  it("keeps real amounts, safe labels and incomplete meters within one row", () => {
    const active = start.reduce(reduceProgress, initialProgress);
    const frame = (width: number, done: number, total?: number, ascii = false) => {
      const state = reduceProgress(active, {
        _tag: "UnitProgress",
        seq: 4,
        atMs: 4,
        unitId: "download-a",
        unit: "bytes",
        done,
        ...(total === undefined ? {} : { total }),
      });
      return liveActivity(
        state,
        undefined,
        "observed",
        width,
        { width, colors: false, glyphs: ascii ? asciiGlyphs : unicodeGlyphs },
        0,
      );
    };
    expect(frame(80, 1_999_999, 2_000_000)).toMatch(/━{15}─ +1999999 \/ 2000000 B/u);
    expect(frame(80, 301, 502, true)).toMatch(/#{9}-{7} +301 \/ 502 B/u);
    expect(frame(40, 301)).toBe("Fetching review  301 B");
    const long = {
      ...active,
      units: active.units.map((unit) => ({ ...unit, label: "界👩‍💻\r\n\u001b[2J".repeat(20) })),
    };
    for (const width of [20, 40, 80]) {
      const label = liveActivity(
        long,
        undefined,
        "observed",
        width,
        { width, colors: false, glyphs: unicodeGlyphs },
        0,
      );
      expect(displayWidth(label)).toBeLessThan(width);
      expect(label).not.toContain("\u001b");
      expect(label).not.toMatch(/[\r\n]/u);
    }
  });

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
    readonly phase?: "resolution" | "acquisition";
    readonly columns?: number;
    readonly quiet?: boolean;
    readonly tty?: boolean;
    readonly live?: boolean;
    readonly motion?: boolean;
    readonly hold?: Latch.Latch;
    readonly fail?: boolean;
  } = {},
) {
  const streams = makeTestOutputStreams({
    stderrIsTTY: options.tty ?? true,
    columns: options.columns ?? 40,
  });
  const output = yield* Output.pipe(
    Effect.provide(
      Layer.provide(
        outputState({ quiet: options.quiet ?? false, motion: options.motion ?? true }),
        streams.layer,
      ),
    ),
  );
  const hold = options.hold;
  const screen =
    hold === undefined && !options.fail
      ? output
      : {
          ...output,
          stdio: Stdio.make({
            ...output.stdio,
            stderr: () =>
              outputSink((text) =>
                hold === undefined
                  ? Effect.fail(new OutputWriteFailed({ channel: "stderr", reason: "EPIPE" }))
                  : hold.await.pipe(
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
  yield* observeOperation(
    screen,
    lifecycle,
    options.live
      ? operationPresentation({ imperative: "install", past: "Installed", gerund: "Installing" })
      : undefined,
  );
  for (const event of start)
    yield* lifecycle.publish((seq, atMs) =>
      event._tag === "PhaseStarted"
        ? { ...event, phase: options.phase ?? event.phase, seq, atMs }
        : { ...event, seq, atMs },
    );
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
  it.effect.each(["resolution", "acquisition"] as const)(
    "shows only the current source work during %s",
    (phase) =>
      Effect.gen(function* () {
        const { lifecycle, lines } = yield* observeDownload({
          live: true,
          phase,
          columns: phase === "resolution" ? 30 : 80,
        });
        const files = yield* Latch.make(false);
        const refs = yield* Latch.make(false);
        const run = (label: string, work: Effect.Effect<void>) =>
          observeSourceWork(label, work).pipe(
            Effect.provideService(CurrentOperationUnit, { unitId: "download-a" }),
            Effect.provideService(OperationLifecycle, lifecycle),
            Effect.forkScoped,
          );
        const report = yield* makeThrottledUnitProgress({ unit: "files" });
        yield* run("HTTP files", report(6, 167).pipe(Effect.andThen(files.await)));
        yield* TestClock.adjust(499);
        expect(lines).toEqual([]);
        yield* TestClock.adjust(1);
        expect(lines.at(-1)).toMatch(/HTTP files.*6\/167 files/u);
        yield* run("Git references", refs.await);
        yield* TestClock.adjust(125);
        expect(lines.at(-1)).toContain("2 running");
        expect(lines.at(-1)).not.toMatch(/HTTP|Git|167/u);
        yield* files.open;
        yield* TestClock.adjust(125);
        expect(lines.at(-1)).toContain("Git references");
        expect(lines.at(-1)).not.toMatch(/HTTP|167/u);
        yield* refs.open;
        yield* TestClock.adjust(125);
        expect(lines.at(-1)).toContain("review");
        expect(lines.at(-1)).not.toMatch(/HTTP|167|Git/u);
        yield* lifecycle.settle("completed");
        yield* lifecycle.drained.await;
      }).pipe(Effect.scoped),
  );

  it.effect(
    "moves after half a second, skips occupied ticks and drains without a final frame",
    () =>
      Effect.gen(function* () {
        const quick = yield* observeDownload({ live: true });
        yield* TestClock.adjust(300);
        yield* quick.lifecycle.settle("completed");
        yield* quick.lifecycle.drained.await;
        const { screen, lines, lifecycle } = yield* observeDownload({ live: true });
        yield* TestClock.adjust(499);
        expect(lines).toEqual([]);
        yield* TestClock.adjust(1);
        expect(lines[0]).toContain("Fetching review");
        yield* TestClock.adjust(124);
        expect(lines).toHaveLength(1);
        yield* TestClock.adjust(1);
        expect(lines[1]).toContain("Fetching review");
        expect(lines[1]).not.toBe(lines[0]);
        yield* screen.diagnostic.withPermit(TestClock.adjust(1000));
        expect(lines).toHaveLength(2);
        yield* TestClock.adjust(125);
        expect(lines).toHaveLength(3);
        yield* lifecycle.settle("completed");
        yield* lifecycle.drained.await;
        yield* TestClock.adjust("1 minute");
        expect(lines).toHaveLength(4);
        expect(lines.at(-1)).toBe("\r\u001b[K");
        expect(lines.join("")).not.toMatch(/[\n%]/u);
        expect(quick.lines).toEqual([]);
      }).pipe(Effect.scoped),
  );

  it.effect(
    "coalesces reports, shows a two-second pause and acknowledges a real increase once",
    () =>
      Effect.gen(function* () {
        const { report, lines } = yield* observeDownload({ live: true });
        yield* report(301);
        yield* TestClock.adjust(500);
        expect(lines[0]).toContain("301 / 502 B");
        yield* TestClock.adjust(1999);
        expect(lines).toHaveLength(1);
        yield* TestClock.adjust(1);
        expect(lines[1]).toContain("Still at");
        yield* report(301);
        yield* TestClock.adjust(2000);
        expect(lines).toHaveLength(2);
        yield* report(351);
        yield* TestClock.adjust(125);
        expect(lines[2]).toMatch(/Moving again\s+351 \/ 502 B/u);
        yield* report(351);
        yield* TestClock.adjust(1000);
        expect(lines.join("").match(/Moving again/gu)).toHaveLength(1);
        yield* report(12, 900);
        yield* TestClock.adjust(125);
        expect(lines.at(-1)).toContain("12 / 900 B");
        expect(lines.at(-1)).not.toMatch(/Moving again|Still at/u);
      }).pipe(Effect.scoped),
  );

  it.effect("keeps the static schedule when motion is disabled", () =>
    Effect.gen(function* () {
      const { lines, report } = yield* observeDownload({ live: true, motion: false });
      yield* report(301);
      yield* TestClock.adjust(1499);
      expect(lines).toEqual([]);
      yield* TestClock.adjust(1);
      expect(lines[0]).toContain("301 / 502 B");
      yield* TestClock.adjust("1 minute");
      expect(lines.length).toBeLessThanOrEqual(4);
      expect(lines.join("")).not.toContain("\r");
      expect(lines.join("")).not.toContain("\u001b");
    }).pipe(Effect.scoped),
  );

  it.effect("preserves a broken pipe during an interrupted paint", () =>
    Effect.gen(function* () {
      const { lines, lifecycle, screen } = yield* observeDownload({ live: true, fail: true });
      yield* TestClock.adjust(500);
      yield* lifecycle.settle("interrupted");
      yield* lifecycle.drained.await;
      expect(yield* Effect.flip(checkDelivery(screen))).toMatchObject({
        channel: "stderr",
        reason: "EPIPE",
      });
      yield* TestClock.adjust("1 minute");
      expect(lines).toEqual([]);
    }).pipe(Effect.scoped),
  );
  it.effect("stops drawing and records typed delivery failure for a wedged sink", () =>
    Effect.gen(function* () {
      const hold = yield* Latch.make(false);
      const { lines, lifecycle, screen } = yield* observeDownload({ live: true, hold });
      yield* TestClock.adjust(500);
      yield* lifecycle.settle("completed");
      yield* TestClock.adjust(5000);
      expect(lifecycle.drained.isOpen()).toBe(true);
      expect(yield* Effect.flip(checkDelivery(screen))).toMatchObject({
        channel: "stderr",
        reason: "Unknown",
      });
      yield* hold.open;
      yield* TestClock.adjust("1 minute");
      expect(lines).toEqual([]);
    }).pipe(Effect.scoped),
  );

  it.effect("keeps a burst and a steady transfer on the same draw schedule", () =>
    Effect.gen(function* () {
      const burst = yield* observeDownload({ live: true });
      const steady = yield* observeDownload({ live: true });
      for (let step = 1; step <= 5; step++) {
        for (let n = 0; n < 2000; n++) yield* burst.report(step * 60);
        yield* steady.report(step * 60);
        yield* TestClock.adjust(600);
      }
      expect(burst.lines).toEqual(steady.lines);
      expect(steady.lines).toHaveLength(5);
      expect(steady.lines.join("")).not.toMatch(/Still at|Moving again|\n/u);
    }).pipe(Effect.scoped),
  );

  it.effect("drains a held redraw before clearing it and releasing settlement", () =>
    Effect.gen(function* () {
      const hold = yield* Latch.make(false);
      const { lines, lifecycle } = yield* observeDownload({ live: true, hold });
      yield* TestClock.adjust(500);
      yield* lifecycle.settle("interrupted");
      yield* TestClock.adjust(100);
      expect(lifecycle.drained.isOpen()).toBe(false);
      expect(lines).toEqual([]);
      yield* hold.open;
      yield* lifecycle.drained.await;
      yield* TestClock.adjust("1 minute");
      expect(lines).toHaveLength(2);
      expect(lines.at(-1)).toBe("\r\u001b[K");
    }).pipe(Effect.scoped),
  );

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
