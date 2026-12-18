import * as textFormat from "./paint-text.js";
import { checkDelivery, observeOperation, writeNote } from "./index.js";
import { describe, expect, it } from "@effect/vitest";
import * as TestClock from "effect/testing/TestClock";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { defineSpecification } from "@agentxm/specification-metadata";
import {
  makeOperationLifecycle,
  operationPresentation,
  type OperationEvent,
} from "@agentxm/workspace-kernel/operations";
import { Output, outputState } from "./output.js";
import { makeTestOutputStreams } from "./streams.js";
import { progressTransitionDoc } from "./progress-view.js";
import { initialProgress, reduceProgress } from "./progress.js";
import { paintText } from "./paint-text.js";
import {
  makeTerminalReplay,
  replayBytes,
  terminalTranscript,
} from "@agentxm/test-support/terminal-replay";

export const specification = defineSpecification({
  requirement: "cli/output-preserves-committed-history",
  title: "CLI output preserves the story already told",
  statement:
    "AXM human output shall preserve committed context, phase dispositions, decisions and exceptions in emission order through later activity, interaction, resize and settlement, replace only active controls or activity during animation, append each observed failure reason or identify an earlier unit with the same reported failure, and defer reasonless failures and reasonless acquisition stops to the final result at normal detail.",
  class: "human-factors",
  role: "experience",
  goals: ["actionable-diagnostics", "extension-adoption"],
  methods: ["example"],
  derivedFrom: ["cli/unsettled-units-state-their-reason"],
  supersedes: ["cli/live-progress-retains-settled-units"],
  assumptions: ["The terminal retains enough scrollback for the invocation."],
  openQuestions: [],
  limitations: [
    {
      limitation:
        "Headless terminal replay interprets emitted control bytes but cannot establish every terminal's resize/reflow behavior.",
      retirementCondition:
        "Representative real-terminal and PTY resize observations supplement emulator evidence.",
    },
  ],
});

const failure: OperationEvent = {
  _tag: "UnitResolved",
  seq: 3,
  atMs: 3,
  unitId: "failed-unit",
  label: "@acme/skills/review",
  index: 0,
  total: 12,
  state: "failed",
  failure: { category: "network", detail: "The registry refused the request." },
};

const history: ReadonlyArray<OperationEvent> = [
  {
    _tag: "OperationStarted",
    seq: 1,
    atMs: 1,
    operationId: "test",
    name: "Updating extensions",
    mode: "apply",
  },
  { _tag: "PhaseStarted", seq: 2, atMs: 2, phase: "apply" },
  failure,
  ...Array.from({ length: 20 }, (_, index): OperationEvent => ({
    _tag: "UnitResolved",
    seq: 4 + index,
    atMs: 4 + index,
    unitId: `unit-${String(index)}`,
    label: `unit ${String(index)}`,
    index: index + 1,
    state: "committed",
  })),
  { _tag: "PhaseStarted", seq: 24, atMs: 24, phase: "validation" },
];

describe("Committed CLI history", () => {
  for (const columns of [20, 40, 80, 200]) {
    it.effect(
      `retains reasons and notes after a long operation at ${String(columns)} columns`,
      () => {
        const streams = makeTestOutputStreams({
          stdoutIsTTY: true,
          stderrIsTTY: true,
          columns,
          rows: 4,
        });
        const layer = Layer.provide(
          outputState({ colors: { stdout: false, stderr: false } }),
          streams.layer,
        );
        return Effect.gen(function* () {
          const terminal = yield* makeTerminalReplay({ columns, rows: 4, convertEol: true });
          const screen = yield* Output;
          const lifecycle = yield* makeOperationLifecycle({
            name: "Updating extensions",
            mode: "apply",
          });
          yield* observeOperation(
            screen,
            lifecycle,
            operationPresentation({ imperative: "update", past: "Updated", gerund: "Updating" }),
          );
          yield* writeNote(screen, [textFormat.paragraph({ text: "Review context remains" })]);
          for (const event of history) {
            yield* lifecycle.publish((seq, atMs) => ({ ...event, seq, atMs }));
            if (event._tag === "PhaseStarted") yield* TestClock.adjust(625);
          }
          expect(streams.state.stderr.join("")).toContain("\r\u001b[K");
          yield* lifecycle.settle("partial");
          yield* lifecycle.drained.await;
          yield* checkDelivery(screen);
          yield* replayBytes(terminal, streams.state.stderr.join(""));
          const output = terminalTranscript(terminal).replace(/\s+/gu, " ");
          expect(output).toContain("Review context");
          expect(output).toContain("The registry refused");
          expect(output).not.toContain("Finished applying");
          expect(output.indexOf("Review context")).toBeLessThan(output.indexOf("The registry"));
        }).pipe(Effect.provide(layer), Effect.scoped);
      },
    );
  }

  it.effect("keeps the same semantic milestones in pipes without control bytes", () => {
    const streams = makeTestOutputStreams();
    const layer = Layer.provide(
      outputState({ colors: { stdout: false, stderr: false } }),
      streams.layer,
    );
    return Effect.gen(function* () {
      const screen = yield* Output;
      const lifecycle = yield* makeOperationLifecycle({
        name: "Updating extensions",
        mode: "apply",
      });
      yield* observeOperation(screen, lifecycle);
      for (const event of history)
        yield* lifecycle.publish((seq, atMs) => ({ ...event, seq, atMs }));
      yield* lifecycle.settle("partial");
      yield* lifecycle.drained.await;
      const output = streams.state.stderr.join("");
      expect(output).toContain("The registry refused the request.");
      expect(output).not.toContain("Finished applying");
      expect(output).not.toContain("\u001b[");
      expect(output).not.toContain("Working on unit");
    }).pipe(Effect.provide(layer), Effect.scoped);
  });

  it("leaves a failed plan without a unit reason to its final diagnostic", () => {
    const previous = history.slice(0, 2).reduce(reduceProgress, initialProgress);
    const next = reduceProgress(previous, {
      _tag: "UnitResolved",
      seq: 3,
      atMs: 3,
      unitId: "failed-unit",
      label: "Sync plan",
      index: 0,
      state: "failed",
    });
    expect(progressTransitionDoc(previous, next)).toEqual([]);
  });

  it("leaves a reasonless acquisition interruption to the standalone result", () => {
    const previous = { ...initialProgress, phase: "acquisition" as const };
    const next = reduceProgress(previous, {
      _tag: "UnitResolved",
      seq: 3,
      atMs: 3,
      unitId: "download",
      label: "review",
      index: 0,
      state: "interrupted",
    });
    expect(progressTransitionDoc(previous, next)).toEqual([]);
    expect(progressTransitionDoc(previous, next, { detailed: true })).toHaveLength(1);
  });

  it("appends a failure reason immediately, including under quiet", () => {
    const previous = history.slice(0, 2).reduce(reduceProgress, initialProgress);
    const next = reduceProgress(previous, failure);
    const doc = progressTransitionDoc(previous, next, { quiet: true });
    expect(paintText(doc, { width: 80, colors: false }).join("\n")).toContain(
      "The registry refused the request.",
    );
  });
});
