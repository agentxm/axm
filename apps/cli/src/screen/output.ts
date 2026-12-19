import * as textFormat from "./paint-text.js";
import { withWork } from "@agentxm/host-primitives/work-observation";
import * as Stdio from "effect/Stdio";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import { Prompt } from "effect/cli";
import { promptTheme, runPrompt } from "./ask/prompt.js";
import { asciiGlyphs, unicodeGlyphs } from "./glyphs.js";

import * as Context from "effect/Context";
import * as Terminal from "effect/Terminal";

import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";
import {
  subscribeLossless,
  type OperationLifecycleService,
  type OperationPresentation,
} from "@agentxm/workspace-kernel/operations";

import { promptAvailability, Verbosity } from "../cli-flags/index.js";
import { makeJsonSuccessEnvelope } from "../cli-runtime/json-envelope.js";
import { resultCompletion, type ResultCompletion } from "../cli-runtime/result-completion.js";
import type { OperationExit } from "../cli-runtime/operation-exit.js";
import { processOutcome, type ProcessOutcome } from "../cli-runtime/process-outcome.js";
import { promptRequired, type InteractiveGuard } from "./ask/ask.js";

import { parkedOnWait, runWait, type WaitSurface } from "./wait/run.js";
import type { WaitActions, WaitView } from "./wait/wait.js";
import type { Lines } from "./doc.js";
import type { Palette } from "./identity.js";

import * as Clock from "effect/Clock";
import * as Fiber from "effect/Fiber";
import * as Schedule from "effect/Schedule";
import * as Duration from "effect/Duration";
import { displayWidth } from "./width.js";
import { liveActivity, progressActivity, progressTransitionDoc } from "./progress-view.js";

import { encodeMachineEvent, instructionEvent, logEvent, progressEvent } from "./machine-events.js";

import type { Glyphs } from "./glyphs.js";
import {
  activeUnit,
  initialProgress,
  reduceProgress,
  sampleActivity,
  continuesMeasurement,
  type ActivitySample,
} from "./progress.js";
import {
  Dimensions,
  acknowledgedStdio,
  write,
  checkDelivery,
  type Channels,
  CredentialDeliveryFailed,
  OutputWriteFailed,
} from "./streams.js";
import { terminalPolicy } from "./output-policy.js";

import { ensureNewline, streamPaintWidth } from "./presenter-helpers.js";

import type { FailureSuggestedAction } from "@agentxm/workspace-kernel/operations";

export interface LogRecord {
  readonly level: "trace" | "debug" | "info" | "warn" | "error" | "fatal";
  readonly message: string;
}

const visibleSuggestions = (options: ResultOptions | undefined): ReadonlyArray<SuggestedAction> =>
  options?.withoutSuggestions === true ? [] : (options?.suggestions ?? []);

const encodeJson = <S extends Schema.Top>(data: Schema.Schema.Type<S>, schema: S) =>
  // Machine results are constructed from the schema's Type. Failure proves a
  // violated application invariant rather than a recoverable user error.
  // eslint-disable-next-line no-restricted-syntax -- schema/type mismatch is a defect.
  Schema.encodeEffect(schema)(data).pipe(Effect.orDie);

const logLevel = (level: LogRecord["level"]): "info" | "warn" | "error" => {
  if (level === "warn") return "warn";
  if (level === "error" || level === "fatal") return "error";
  return "info";
};

export interface SuggestionOptions {
  readonly suggestions?: ReadonlyArray<FailureSuggestedAction>;
  readonly withoutSuggestions?: boolean;
}

export interface ResultOptions extends SuggestionOptions {
  /** A machine envelope's summary; the human document states its own facts. */
  readonly summary?: string;
  readonly completion?: ResultCompletion;
  readonly diagnosticId?: string;
}

/** Invocation state shared by commands, the logger and the operation observer.
 * All input and output goes through Effect Terminal and Stdio.
 */
interface Destination extends Channels {
  readonly machine: boolean;
  readonly interactive: boolean;
  readonly activity: boolean;
  readonly motion: boolean;
  readonly live: Ref.Ref<string>;
  readonly quiet: boolean;
  readonly colors: { readonly stdout: boolean; readonly stderr: boolean };
  readonly palette: Palette;
  readonly emoji: boolean;
  readonly glyphs: Glyphs;
  readonly terminal: Option.Option<Terminal.Terminal>;
  readonly promptTheme: Prompt.Theme;
  readonly facts: Effect.Effect<{
    readonly stdoutIsTTY: boolean;
    readonly stderrIsTTY: boolean;
    readonly stdoutColumns: number;
    readonly columns: number;
    readonly rows: number;
  }>;
  readonly written: Ref.Ref<boolean>;
  readonly input: Semaphore.Semaphore;
  readonly diagnostic: Semaphore.Semaphore;
}

export class Output extends Context.Service<Output, Destination>()("axm.sh/screen/output") {}

export const outputState = (options: {
  readonly machine?: boolean;
  readonly interactive?: boolean;
  readonly activity?: boolean;
  readonly motion?: boolean;
  readonly quiet?: boolean;
  readonly colors?: Destination["colors"];
  readonly palette?: Palette;
  readonly emoji?: boolean;
  readonly glyphs?: Glyphs;
}) =>
  Layer.effect(
    Output,
    Effect.gen(function* () {
      const stdio = yield* Stdio.Stdio;
      const size = yield* Dimensions;
      const machine = options.machine === true;
      const stdoutIsTTY = !machine && (yield* stdio.stdoutIsTerminal);
      const stderrIsTTY = !machine && (yield* stdio.stderrIsTerminal);
      const colors = options.colors ?? { stdout: false, stderr: false };
      const glyphs = options.glyphs ?? unicodeGlyphs;
      return {
        stdio,
        machine,
        interactive: options.interactive ?? true,
        motion: options.motion ?? true,
        live: yield* Ref.make(""),
        activity: stderrIsTTY && (options.activity ?? true),
        quiet: options.quiet === true,
        colors,
        palette: options.palette ?? "ansi",
        emoji: options.emoji === true && !machine && !options.quiet,
        glyphs,
        promptTheme: promptTheme(colors.stderr, glyphs === asciiGlyphs, options.palette),
        terminal: yield* Effect.serviceOption(Terminal.Terminal),
        facts: Effect.map(size, (dimensions) => ({ ...dimensions, stdoutIsTTY, stderrIsTTY })),
        written: yield* Ref.make(false),
        failures: yield* Ref.make<Partial<Record<"stdout" | "stderr", OutputWriteFailed>>>({}),
        input: yield* Semaphore.make(1),
        diagnostic: yield* Semaphore.make(1),
      };
    }),
  );

export const cliOutput = (machine: boolean, quiet = false, interactive = true) =>
  Layer.provide(
    Layer.unwrap(
      Effect.map(terminalPolicy, (policy) =>
        outputState({ machine, quiet, ...policy, interactive: interactive && policy.interactive }),
      ),
    ),
    acknowledgedStdio,
  );

export const outputFacts = (out: Destination) =>
  Effect.map(out.facts, (facts) => ({
    columns: facts.stdoutColumns,
    stdoutIsTTY: facts.stdoutIsTTY,
    colors: out.colors.stdout,
  }));

export const canPrompt = (out: Destination) =>
  Effect.gen(function* () {
    if (
      out.machine ||
      !out.interactive ||
      Option.isNone(out.terminal) ||
      !(yield* promptAvailability)
    )
      return false;
    const facts = yield* out.facts;
    return facts.stderrIsTTY && facts.columns >= 20 && facts.rows >= 4;
  });

// All live writes share the diagnostic permit. Bound acknowledgement below
// the completion drain deadline, including the final erase on a failed TTY.
const writeActivity = (out: Destination, bytes: string) =>
  write(out, "stderr", bytes).pipe(
    Effect.interruptible,
    Effect.timeoutOrElse({
      duration: "4 seconds",
      orElse: () =>
        Ref.update(out.failures, (failures) => ({
          ...failures,
          stderr: new OutputWriteFailed({ channel: "stderr", reason: "Unknown" }),
        })),
    }),
    Effect.uninterruptible,
    Effect.ignore,
  );

const clearActivity = (out: Destination) =>
  Effect.gen(function* () {
    const line = yield* Ref.getAndSet(out.live, "");
    if (!line) return;
    // A resize may already have reflowed the old row. Never erase history.
    const columns = (yield* out.facts).columns;
    yield* writeActivity(out, displayWidth(line) >= columns ? "\n" : "\r\u001b[K");
  });

const finishActivity = (out: Destination) =>
  Effect.flatMap(Ref.get(out.live), (line) =>
    line ? out.diagnostic.withPermit(clearActivity(out)) : Effect.void,
  );

const foreground = <A, E, R>(out: Destination, task: Effect.Effect<A, E, R>) =>
  out.diagnostic.withPermit(Effect.andThen(clearActivity(out), task));

const askPrompt =
  (multiSelect: boolean) =>
  <A>(out: Destination, prompt: Prompt.Prompt<A>, guard: InteractiveGuard) =>
    out.input.withPermit(
      Effect.gen(function* () {
        if (!(yield* canPrompt(out)) || Option.isNone(out.terminal))
          return yield* promptRequired(guard);
        const { arrowUp, arrowDown } = out.promptTheme;
        const picker = multiSelect
          ? {
              help: yield* render(out, [textFormat.multiSelectHelp(arrowUp + arrowDown)], "stderr"),
              cancelled: render(out, [textFormat.cancelledSelection(guard.message)], "stderr"),
            }
          : undefined;
        const intro = picker
          ? write(out, "stderr", (out.quiet ? "" : "\n") + picker.help)
          : Effect.void;
        return yield* foreground(
          out,
          intro.pipe(
            Effect.andThen(
              runPrompt(prompt, out.terminal.value, out, out.facts, out.promptTheme, picker),
            ),
          ),
        );
      }),
    );

export const ask = askPrompt(false);
export const askMultiSelect = askPrompt(true);

const emit = (out: Destination, event: Parameters<typeof encodeMachineEvent>[0]) =>
  write(out, "stderr", encodeMachineEvent(event));

const writeJson = (out: Destination, content: string) =>
  Ref.getAndSet(out.written, true).pipe(
    Effect.flatMap((written) =>
      written
        ? Effect.die(
            new Error(
              "Machine-output contract violation: stdout must contain at most one complete JSON document.",
            ),
          )
        : write(out, "stdout", content),
    ),
  );

export const outputStyle = (out: Destination, stream: "stdout" | "stderr") =>
  Effect.gen(function* () {
    const facts = yield* out.facts;
    const verbosity = yield* Effect.serviceOption(Verbosity);
    const isTTY = stream === "stdout" ? facts.stdoutIsTTY : facts.stderrIsTTY;
    return {
      width: streamPaintWidth(isTTY, stream === "stdout" ? facts.stdoutColumns : facts.columns),
      colors: out.colors[stream],
      palette: out.palette,
      emoji: out.emoji && isTTY,
      verbose: Option.exists(verbosity, (level) => level.isAtLeast("verbose")),
      interactive: isTTY && out.interactive && !out.quiet,
      glyphs: out.glyphs,
    };
  });

const render = (out: Destination, doc: Lines, stream: "stdout" | "stderr") =>
  outputStyle(out, stream).pipe(
    Effect.map((style) => ensureNewline(textFormat.paintText(doc, style).join("\n"))),
    withWork("axm.cli.render", {
      attributes: {
        "axm.output.channel": stream,
        "axm.output.format": "text",
        "axm.work.executed": 1,
      },
    }),
  );

export const writeResult = (
  out: Destination,
  content: Lines | string,
): Effect.Effect<void, OutputWriteFailed> => {
  if (typeof content === "string")
    return out.machine ? writeJson(out, content) : foreground(out, write(out, "stdout", content));
  if (out.machine) return Effect.void;
  return foreground(
    out,
    Effect.gen(function* () {
      const text = yield* render(out, content, "stdout");
      if (text.length === 0) return;
      // Each rendering trims its outer gaps. Separate a preview from a later
      // result just as if both had been painted together.
      const previous = yield* Ref.getAndSet(out.written, true);
      yield* write(out, "stdout", previous ? `\n${text}` : text);
    }),
  );
};

export const writeNote = (
  out: Destination,
  content: Lines | string,
): Effect.Effect<void, OutputWriteFailed> => {
  if (typeof content === "string") return foreground(out, write(out, "stderr", content));
  if (out.machine) return Effect.void;
  return foreground(
    out,
    Effect.flatMap(render(out, content, "stderr"), (text) => write(out, "stderr", text)),
  );
};

/** Separate two interactive groups written independently, outside the prompt frame. */
export const writeGap = (out: Destination) =>
  out.machine || out.quiet || !out.interactive
    ? Effect.void
    : Effect.flatMap(out.facts, ({ stderrIsTTY }) =>
        stderrIsTTY ? writeNote(out, "\n") : Effect.void,
      );

export const writeWarnings = (out: Destination, messages: ReadonlyArray<string>) =>
  Effect.forEach(
    messages,
    (message) =>
      out.machine
        ? emit(out, logEvent("warn", message))
        : writeNote(out, [textFormat.headline({ tone: "warn", text: message })]),
    { discard: true },
  );

export const writeInstruction = (out: Destination, doc: Lines) =>
  out.machine
    ? emit(
        out,
        instructionEvent(
          textFormat.paintText(doc, { width: "unbounded", colors: false }).join("\n"),
        ),
      )
    : writeNote(out, doc);

export const writeCredential = (out: Destination, content: string) =>
  checkDelivery(out).pipe(
    Effect.andThen(foreground(out, write(out, "stdout", content))),
    Effect.mapError((cause) => new CredentialDeliveryFailed({ cause })),
  );

export const writeLog = (out: Destination, record: LogRecord) =>
  out.machine
    ? emit(out, logEvent(logLevel(record.level), record.message))
    : writeNote(out, [textFormat.paragraph({ tone: "dim", text: record.message })]);

export const waitForHandoff = <A, E, R>(
  out: Destination,
  view: WaitView,
  awaited: Effect.Effect<A, E, R>,
  actions: WaitActions = {},
) => {
  if (out.machine)
    return parkedOnWait(view, writeInstruction(out, view.brief).pipe(Effect.andThen(awaited)));
  const note: WaitSurface = (doc) => writeNote(out, doc);
  return out.input.withPermit(
    Effect.gen(function* () {
      const interactive = !out.quiet && (yield* canPrompt(out));
      return yield* parkedOnWait(
        view,
        runWait(
          view,
          awaited,
          actions,
          interactive ? Option.getOrUndefined(out.terminal) : undefined,
          note,
        ),
      );
    }),
  );
};

export const observeOperation = (
  out: Destination,
  lifecycle: OperationLifecycleService,
  presentation?: OperationPresentation,
) =>
  Effect.gen(function* () {
    if (out.machine)
      return yield* subscribeLossless(lifecycle, (event) =>
        out.quiet ? Effect.void : emit(out, progressEvent(event)).pipe(Effect.ignore),
      );
    const state = yield* Ref.make(initialProgress);
    const verbosity = yield* Effect.serviceOption(Verbosity);
    const detailed =
      Option.isSome(verbosity) &&
      (verbosity.value.level === "verbose" || verbosity.value.level === "debug");
    // Only the last visible observation is comparable. A lifecycle boundary
    // invalidates it even if the same unit returns between two checks.
    let last: ActivitySample | undefined;
    const started = yield* Clock.monotonicTimeNanos;
    const sample = (movement = false) =>
      out.diagnostic.withPermitsIfAvailable(1)(
        Effect.gen(function* () {
          const elapsed = Duration.toMillis(
            Duration.nanos((yield* Clock.monotonicTimeNanos) - started),
          );
          if (yield* lifecycle.settled) return;
          const current = yield* Ref.get(state);
          const next = sampleActivity(current, last, elapsed);
          if (!next || (movement && next.change !== "resumed")) return;
          last = next;
          const doc = progressActivity(current, elapsed, presentation, next.change);
          const text = yield* render(out, doc, "stderr");
          yield* write(out, "stderr", text);
        }).pipe(Effect.uninterruptible, Effect.ignore),
      );
    const timed = out.activity && !out.quiet;
    const animate =
      presentation !== undefined &&
      ["install", "update", "sync", "uninstall"].includes(presentation.verb.imperative);
    const initial = timed && animate && out.motion ? yield* out.facts : undefined;
    const live = initial !== undefined && initial.columns >= 20 && initial.rows >= 4;
    let frame = 0;
    let changedAt = 0;
    let resumedUntil = 0;
    let fallback = false;
    const tick = out.diagnostic.withPermitsIfAvailable(1)(
      Effect.gen(function* () {
        if ((yield* Ref.get(out.failures)).stderr) return;
        const current = yield* Ref.get(state);
        if (!current.operation || current.settled || (yield* lifecycle.settled)) return;
        const { columns, rows } = yield* out.facts;
        const before = yield* Ref.get(out.live);
        if (columns < 20 || rows < 4 || displayWidth(before) >= columns) {
          fallback = true;
          yield* clearActivity(out);
          return;
        }
        if (current.waiting.length) return yield* clearActivity(out);
        const unit = activeUnit(current);
        const measure = unit?.measure;
        const now = Duration.toMillis(Duration.nanos((yield* Clock.monotonicTimeNanos) - started));
        const prior = before ? last?.unit?.measure : undefined;
        if (!prior || !measure || measure.done !== prior.done) {
          if (prior && measure && last?.change === "unchanged" && measure.done > prior.done)
            resumedUntil = now + 1000;
          else resumedUntil = 0;
          changedAt = now;
        }
        const change =
          measure && measure.done !== measure.total && now - changedAt >= 2000
            ? "unchanged"
            : now < resumedUntil
              ? "resumed"
              : "observed";
        last = { unit, change };
        const line = liveActivity(
          current,
          presentation,
          change,
          columns,
          yield* outputStyle(out, "stderr"),
          frame++,
        );
        if (line === before) return;
        yield* Ref.set(out.live, line);
        yield* writeActivity(out, "\r" + line + "\u001b[K");
      }),
    );
    const staticChecks = sample().pipe(
      Effect.schedule(Schedule.exponential("1500 millis").pipe(Schedule.upTo({ times: 4 }))),
    );
    const activity = live
      ? Effect.gen(function* () {
          yield* Effect.sleep("500 millis");
          while (!fallback && !(yield* lifecycle.settled)) {
            yield* tick;
            if (!fallback) yield* Effect.sleep("125 millis");
          }
          if (fallback) {
            last = undefined;
            yield* staticChecks;
          }
        })
      : staticChecks;
    if (live) yield* Effect.addFinalizer(() => finishActivity(out));
    const timer = timed ? yield* Effect.forkScoped(activity) : undefined;
    yield* subscribeLossless(lifecycle, (event) =>
      Effect.gen(function* () {
        const previous = yield* Ref.get(state);
        const next = reduceProgress(previous, event);
        yield* Ref.set(state, next);
        if (event._tag === "UnitProgress") {
          const prior = previous.units.find((item) => item.id === event.unitId);
          if (last?.unit?.id === event.unitId) {
            if (!continuesMeasurement(prior, event)) last = undefined;
            else if (
              (!live || fallback) &&
              last.change === "unchanged" &&
              event.done > (last.unit.measure?.done ?? event.done)
            ) {
              yield* sample(true);
              // Don't replay a missed recovery when a prompt releases stderr.
              if (last?.change === "unchanged") last = undefined;
            }
          }
          if (!event.attempt || event.attempt.n <= 1 || prior?.attempt?.n === event.attempt.n)
            return;
        } else {
          last = undefined;
          if (live && event._tag === "Waiting") yield* finishActivity(out);
          // Drain an acknowledged sample before releasing the lossless latch,
          // even if the observer's scope outlives the operation.
          if (event._tag === "OperationSettled" && timer) {
            yield* Fiber.interrupt(timer);
            if (live) yield* finishActivity(out);
          }
        }
        const doc = progressTransitionDoc(previous, next, {
          detailed,
          quiet: out.quiet === true,
          presentation,
        });
        if (doc.length > 0) yield* writeNote(out, doc).pipe(Effect.ignore);
      }),
    );
  });

export const emitDocument = <S extends Schema.Top>(
  out: Destination,
  data: Schema.Schema.Type<S>,
  schema: S,
  resultOptions?: ResultOptions,
): Effect.Effect<ProcessOutcome, OutputWriteFailed, OperationExit | S["EncodingServices"]> =>
  Effect.gen(function* () {
    // Drain progress before encoding or writing. Delivery cannot change the
    // producer's verdict, even when the destination fails.
    const completion = yield* resultCompletion(resultOptions?.completion);
    if (out.machine)
      yield* encodeJson(data, schema).pipe(
        Effect.map(
          (encoded) =>
            `${JSON.stringify(
              makeJsonSuccessEnvelope({
                completion,
                result: encoded,
                ...(resultOptions?.diagnosticId === undefined
                  ? {}
                  : { diagnosticId: resultOptions.diagnosticId }),
                ...(resultOptions?.summary === undefined ? {} : { summary: resultOptions.summary }),
                suggestions: visibleSuggestions(resultOptions),
              }),
            )}\n`,
        ),
        withWork("axm.cli.render", {
          attributes: {
            "axm.output.channel": "stdout",
            "axm.output.format": "json",
            "axm.work.executed": 1,
          },
        }),
        Effect.flatMap((content) => writeJson(out, content)),
      );
    return processOutcome(completion.exitCode);
  });

/** Select the output projection once; machine mode never evaluates a human view. */
export const emitResult = <S extends Schema.Top>(
  data: Schema.Schema.Type<S>,
  schema: S,
  human: () => Lines | string,
  options?: ResultOptions,
): Effect.Effect<
  ProcessOutcome,
  OutputWriteFailed,
  OperationExit | Output | S["EncodingServices"]
> =>
  Effect.gen(function* () {
    const screen = yield* Output;
    const outcome = yield* emitDocument(screen, data, schema, options);
    if (!screen.machine) {
      const document = human();
      yield* writeResult(
        screen,
        typeof document === "string" || options?.diagnosticId === undefined
          ? document
          : [
              ...document,
              textFormat.paragraph({ tone: "dim", text: `Diagnostic ID: ${options.diagnosticId}` }),
            ],
      );
    }
    return outcome;
  });
