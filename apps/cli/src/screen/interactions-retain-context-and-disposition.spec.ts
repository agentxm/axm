import * as textFormat from "./paint-text.js";
import { actionList, ask, checkDelivery, waitForHandoff, writeNote } from "./index.js";
import { displayWidth, stripTerminalFormatting } from "./width.js";
// @effect-diagnostics unstableApiUsage:off — TestTerminal scripts the pinned Effect prompts.
import { describe, expect, it } from "@effect/vitest";
import { Prompt } from "effect/cli";
import * as TestClock from "effect/testing/TestClock";
import * as TestTerminal from "effect/testing/TestTerminal";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import * as Terminal from "effect/Terminal";
import { defineSpecification } from "@agentxm/specification-metadata";
import {
  InstallSelectionInteraction,
  ResolvePlanInteraction,
  makeOperationResult,
  makeOperationLifecycle,
  operationPresentation,
  releaseAgeAdmissions,
} from "@agentxm/workspace-kernel/operations";
import { InstallSelectionLive } from "../cli-runtime/extension-selection-interaction-live.js";
import { ResolvePlanInteractionLive } from "../cli-runtime/resolve-plan-interaction-live.js";

import { TestFlagsLayer } from "../cli-flags/index.js";
import { asciiGlyphs, unicodeGlyphs } from "./glyphs.js";
import { Output, outputState, observeOperation } from "./output.js";
import { makeTestOutputStreams } from "./streams.js";

import {
  makeTerminalReplay,
  replayBytes,
  terminalTranscript,
} from "@agentxm/test-support/terminal-replay";

export const specification = defineSpecification({
  requirement: "cli/interactions-retain-context-and-disposition",
  title: "Interactions retain their context and outcome",
  statement:
    "AXM shall preserve review and required-action context, including proposed admissions under release-age exceptions, before interaction controls, append each accepted answer or cancellation and each wait's truthful disposition, and keep input and foreground ownership exclusive while other observed work advances or settles. When a multi-select is cancelled, AXM shall replace its controls, hints and validation messages with one muted line naming the question and stating that it was cancelled. In a migration review AXM shall mark the focused action with a pointer and a color accent when enabled, and show its full extension name whenever space permits alongside the heading, detail and keys. In normal interactive installs, AXM shall separate discovery, selection, review and outcome with one blank line between groups, keep keyboard hints beside their prompt, and align destination paths beneath the install summary.",
  class: "human-factors",
  role: "experience",
  goals: ["actionable-diagnostics", "safe-repetition"],
  methods: ["example"],
  derivedFrom: ["cli/output-preserves-committed-history"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const harness = ({
  quiet = false,
  columns = 80,
  rows = 4,
  open = false,
  colors = false,
  glyphs = unicodeGlyphs,
} = {}) =>
  Effect.gen(function* () {
    const terminal = yield* TestTerminal.make({ open });
    const streams = makeTestOutputStreams({
      stdoutIsTTY: true,
      stderrIsTTY: true,
      columns,
      rows,
    });
    const dependencies = Layer.mergeAll(
      streams.layer,
      Layer.succeed(Terminal.Terminal, terminal),
      TestFlagsLayer({ nonInteractive: false, quiet }),
    );
    const layer = Layer.provideMerge(
      outputState({ colors: { stdout: false, stderr: colors }, glyphs, quiet }),
      dependencies,
    );
    return { layer, streams, terminal };
  });

describe("durable interactions", () => {
  it.effect("keeps discovery, the skill picker and the outcome in separate groups", () =>
    Effect.gen(function* () {
      const h = yield* harness();
      const layer = Layer.provideMerge(InstallSelectionLive, h.layer);
      yield* Effect.gen(function* () {
        const screen = yield* Output;
        const selection = yield* InstallSelectionInteraction;
        yield* h.terminal.inputKey("space");
        yield* h.terminal.inputKey("enter");
        yield* selection.select(
          [
            {
              type: "skill",
              name: "review",
              description: Option.none(),
              group: Option.none(),
              brings: [],
            },
          ],
          "acme/skills",
        );
        yield* writeNote(screen, [textFormat.headline({ tone: "ok", text: "Installed review" })]);
        const terminal = yield* makeTerminalReplay({ rows: 16, convertEol: true });
        yield* replayBytes(terminal, h.streams.state.stderr.join(""));
        const text = terminalTranscript(terminal);
        expect(text).toMatch(
          /Resolved acme\/skills\n[^\n]*Found 1 skill\n\n[^\n]*Move.*Esc Cancel\n[^\n]*Select skills.*review\n\n[^\n]*Installed review/u,
        );
      }).pipe(Effect.provide(layer), Effect.scoped);
    }),
  );

  it.effect.each([
    {
      columns: 80,
      rows: 16,
      validate: false,
      colors: true,
      glyphs: unicodeGlyphs,
      line: "■  Select skills · Cancelled",
    },
    {
      columns: 32,
      rows: 6,
      validate: true,
      colors: false,
      glyphs: asciiGlyphs,
      line: "-  Select skills | Cancelled",
    },
    {
      columns: 20,
      rows: 12,
      validate: true,
      colors: true,
      glyphs: unicodeGlyphs,
      line: "■ skills · Cancelled",
    },
  ])("collapses a cancelled picker at $columns columns without losing discovery", (options) =>
    Effect.gen(function* () {
      const h = yield* harness(options);
      const layer = Layer.provideMerge(InstallSelectionLive, h.layer);
      yield* Effect.gen(function* () {
        const selection = yield* InstallSelectionInteraction;
        const candidates = Array.from({ length: 27 }, (_, index) => ({
          type: "skill" as const,
          name: `skill-${index}`,
          description: Option.none(),
          group: Option.none(),
          brings: [],
        }));
        if (options.validate) {
          yield* h.terminal.inputKey("down");
          yield* h.terminal.inputKey("enter");
        }
        yield* h.terminal.inputKey("escape");
        const error = yield* Effect.flip(selection.select(candidates, "acme/skills"));
        expect(error._tag).toBe("InstallSelectionCancelled");
        const bytes = h.streams.state.stderr.join("");
        if (options.validate) expect(bytes).toContain("At least 1");
        const terminal = yield* makeTerminalReplay({
          columns: options.columns,
          rows: options.rows,
          convertEol: true,
        });
        yield* replayBytes(terminal, bytes);
        const text = terminalTranscript(terminal);
        expect(text).toMatch(/Resolved\s+acme\/skills\n[^\n]*Found 27 skills\n\n/u);
        expect(text.split("\n\n").slice(1)).toEqual([options.line]);
        const mark = terminal.buffer.active.getLine(text.split("\n").length - 1)?.getCell(0);
        expect(Boolean(mark?.isDim())).toBe(options.colors);
        expect(h.streams.state.stdout).toEqual([]);
      }).pipe(Effect.provide(layer), Effect.scoped);
    }),
  );

  it.effect.each([
    { rows: 6, colors: true, glyphs: unicodeGlyphs },
    { rows: 5, colors: false, glyphs: asciiGlyphs },
  ])("keeps the focused migration action and keys visible in $rows rows", (options) =>
    Effect.gen(function* () {
      const h = yield* harness({ columns: 40, ...options });
      const title = "@acme/skills/inspect-deprecated-extensions";
      const prompt = actionList("Deprecated extensions", [
        { title, detail: "Superseded", actions: ["replace", "keep"], recommended: "replace" },
      ]);
      yield* h.terminal.inputKey("enter");
      yield* Effect.gen(function* () {
        yield* ask(yield* Output, prompt, { message: "Review deprecated extensions" });
      }).pipe(Effect.provide(h.layer), Effect.scoped);
      const [frame = ""] = h.streams.state.stderr;
      const text = stripTerminalFormatting(frame);
      expect(text).toMatch(/^[>❯] replace @acme\/skills\//mu);
      expect(frame.includes("\u001b[36m")).toBe(options.colors);
      expect(text).toContain("Superseded");
      expect(text).toContain("Enter review");
      expect(text).toContain("Esc cancel");
      const lines = text.split("\n");
      expect(lines.length).toBeLessThanOrEqual(options.rows);
      expect(lines.every((line) => displayWidth(line) < 40)).toBe(true);
      if (options.rows === 6) expect(text.replaceAll(/\n +/gu, "")).toContain(title);
    }),
  );

  it.effect.each([
    {
      level: "confirmable",
      id: "source-change",
      detail: "The authored source will be replaced.",
    },
    {
      level: "override-required",
      id: "external-execution-changes",
      policy: "accept-execution-changes",
      requiredFlag: "--accept-execution-changes",
      detail: "The hook will run a new command.",
    },
  ] as const)("retains a required candidate and $level risk before quiet approval", (risk) =>
    Effect.gen(function* () {
      const h = yield* harness({ quiet: true });
      const layer = Layer.provideMerge(ResolvePlanInteractionLive, h.layer);
      yield* Effect.gen(function* () {
        const screen = yield* Output;
        const interaction = yield* ResolvePlanInteraction;
        const review = makeOperationResult({
          name: "Replace source",
          description: Option.none(),
          mode: "apply",
          atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
          riskConditions: [risk],
          releaseAge: {
            evaluatedAt: "2026-09-21T18:00:00Z",
            holdbacks: [],
            bypasses: [
              {
                packageKey: "review-package",
                proposedBy: ["skill:review"],
                reason: "minimum-release-age",
                target: "@acme/skills/review",
                dependencyPath: ["@acme/skills/review"],
                candidateVersion: "2.0.0",
                publishedAt: "2026-09-21T16:44:17.865Z",
                eligibleAt: "2026-09-22T16:44:17.865Z",
                minimumReleaseAgeSeconds: 86_400,
                bypassCause: "ignore-flag",
              },
            ],
          },
          units: [
            {
              id: "skill:review",
              label: "@acme/skills/review",
              state: "ready",
              proposal: "updated",
            },
          ],
        });
        yield* interaction.presentPlan(review);
        yield* h.terminal.inputKey("enter");
        expect(
          yield* interaction.confirmApplyChanges({ command: ["sync"], arguments: [] }, review),
        ).toBe("declined");
        yield* checkDelivery(screen);
        const terminal = yield* makeTerminalReplay({ rows: 4, convertEol: true });
        yield* replayBytes(terminal, h.streams.state.stderr.join(""));
        const text = terminalTranscript(terminal).replace(/\s+/gu, " ");
        expect(text).toContain(risk.detail);
        expect(text.match(/would be allowed before/gu)).toHaveLength(1);
        expect(text).toContain("--ignore-release-age");
        expect(text.indexOf("--ignore-release-age")).toBeLessThan(text.indexOf("Apply changes?"));
        expect(releaseAgeAdmissions({ ...review, declined: true })).toMatchObject([
          { admission: "evaluated" },
        ]);
        expect(text).toContain("Replace source (@acme/skills/review). Apply changes?");
        expect(text).toContain("@acme/skills/review");
        expect(text.indexOf(risk.detail)).toBeLessThan(text.indexOf("Apply changes?"));
        expect(text.indexOf("@acme/skills/review")).toBeLessThan(text.indexOf("Apply changes?"));
        expect(text).toMatch(/Apply changes\?.*no/iu);
        expect(text).not.toContain("Apply changes details");
      }).pipe(Effect.provide(layer), Effect.scoped);
    }),
  );

  for (const key of ["escape", "ctrl+c", "ctrl+d", "eof"]) {
    it.effect(`restores the cursor and records cancellation on ${key}`, () =>
      Effect.gen(function* () {
        const h = yield* harness();
        if (key !== "eof")
          yield* h.terminal.inputKey(key.replace("ctrl+", ""), { ctrl: key.startsWith("ctrl+") });
        const error = yield* Effect.gen(function* () {
          const screen = yield* Output;
          return yield* ask(screen, Prompt.Confirm({ message: "Apply?", initial: false }), {
            message: "Apply?",
          });
        }).pipe(Effect.flip, Effect.provide(h.layer));
        expect(error._tag).toBe("QuestionCancelled");
        const bytes = h.streams.state.stderr.join("");
        expect(bytes).toContain("\u001b[?25h");
        expect(bytes).toContain("Cancelled.");
        expect(h.streams.state.stdout).toEqual([]);
      }),
    );
  }

  it.effect(
    "clears the live line, queues a note and drains while a native question owns input",
    () =>
      Effect.gen(function* () {
        const h = yield* harness({ open: true });
        yield* Effect.gen(function* () {
          const screen = yield* Output;
          const lifecycle = yield* makeOperationLifecycle({ name: "Sync", mode: "apply" });
          yield* observeOperation(
            screen,
            lifecycle,
            operationPresentation({ imperative: "sync", gerund: "Syncing", past: "Synced" }),
          );
          yield* lifecycle.publish((seq, atMs) => ({
            _tag: "OperationStarted",
            operationId: "sync",
            name: "Sync",
            mode: "apply",
            seq,
            atMs,
          }));
          yield* TestClock.adjust(500);
          const bytes = () => h.streams.state.stderr.join("");
          expect(bytes()).toContain("Sync");
          const question = yield* ask(
            screen,
            Prompt.Confirm({ message: "Apply?", initial: false }),
            { message: "Apply?" },
          ).pipe(Effect.forkChild);
          yield* TestClock.adjust(1);
          const held = bytes();
          expect(held).toContain("\r\u001b[K");
          expect(held).toContain("Apply?");
          const note = yield* writeNote(screen, "Retained note\n").pipe(Effect.forkChild);
          yield* TestClock.adjust(2000);
          expect(bytes()).toBe(held);
          yield* lifecycle.settle("completed");
          yield* lifecycle.drained.await;
          expect(bytes()).toBe(held);
          yield* h.terminal.inputKey("y");
          expect(yield* Fiber.join(question)).toBe(true);
          yield* Fiber.join(note);
          yield* TestClock.adjust(1000);
          const terminal = yield* makeTerminalReplay({ convertEol: true });
          yield* replayBytes(terminal, bytes());
          expect(terminalTranscript(terminal)).toMatch(/Apply\?.*yes[\s\S]*Retained note/iu);
          expect(terminalTranscript(terminal)).not.toContain("Sync");
        }).pipe(Effect.provide(h.layer), Effect.scoped);
      }),
  );

  it.effect("serializes concurrent questions and records both answers", () =>
    Effect.gen(function* () {
      const h = yield* harness();
      yield* h.terminal.inputKey("y");
      yield* h.terminal.inputKey("n");
      yield* Effect.gen(function* () {
        const screen = yield* Output;
        const confirm = (message: string) =>
          ask(screen, Prompt.Confirm({ message, initial: false }), { message });
        const first = yield* confirm("First decision?").pipe(Effect.forkChild);
        yield* Effect.yieldNow;
        const second = yield* confirm("Second decision?").pipe(Effect.forkChild);
        expect(yield* Fiber.join(first)).toBe(true);
        expect(yield* Fiber.join(second)).toBe(false);
      }).pipe(Effect.provide(h.layer));
      const terminal = yield* makeTerminalReplay({ convertEol: true });
      yield* replayBytes(terminal, h.streams.state.stderr.join(""));
      expect(terminalTranscript(terminal)).toMatch(
        /First decision.*yes[\s\S]*Second decision.*no/iu,
      );
    }).pipe(Effect.scoped),
  );

  for (const quiet of [false, true]) {
    for (const fails of [false, true]) {
      it.effect(
        `retains wait instructions and a truthful ending (quiet=${quiet}, fails=${fails})`,
        () =>
          Effect.gen(function* () {
            const h = yield* harness({ quiet });
            yield* Effect.gen(function* () {
              const screen = yield* Output;
              yield* TestClock.setTime(10_000);
              yield* Effect.result(
                waitForHandoff(
                  screen,
                  {
                    subject: "review",
                    label: "Browser review",
                    detail: "waiting on you",
                    status: "Waiting for browser review",
                    brief: [
                      textFormat.paragraph({
                        text: [
                          { text: "Open " },
                          { text: "https://review.example/request-123", copyable: true },
                        ],
                      }),
                    ],
                  },
                  fails
                    ? Effect.fail("Review rejected")
                    : TestClock.setTime(0).pipe(
                        Effect.andThen(TestClock.adjust("250 millis")),
                        Effect.as("Review resolved"),
                      ),
                ),
              );
              yield* writeNote(screen, [textFormat.paragraph({ text: "Next activity" })]);
              yield* checkDelivery(screen);
              const terminal = yield* makeTerminalReplay({ rows: 4, convertEol: true });
              yield* replayBytes(terminal, h.streams.state.stderr.join(""));
              const text = terminalTranscript(terminal).replace(/\s+/gu, " ");
              expect(text).toContain("https://review.example/request-123");
              expect(text).toContain(
                fails ? "waiting ended before completion" : "wait ended after 250ms",
              );
              expect(text).not.toContain("Authorized");
              expect(text.indexOf("https://review.example")).toBeLessThan(
                text.indexOf("Next activity"),
              );
            }).pipe(Effect.provide(h.layer), Effect.scoped);
          }),
      );
    }
  }
});
