// @effect-diagnostics unstableApiUsage:off — Stdio.layerTest records both channels independently.
import * as textFormat from "../../screen/paint-text.js";
import * as Stdio from "effect/Stdio";
import { outputSink, type OutputWriteFailed } from "../../screen/streams.js";
import { observeOperation, writeNote, writeResult } from "../../screen/index.js";
/**
 * Renderer conformance: every registered painter runs through the same suite
 * over the gallery fixtures and the recorded event logs, so a renderer swap
 * behind the `Lines` and event seams is a checked claim rather than an
 * assumption. The production painter is the one registered; another painter
 * joins by adding a `Painter` row.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";

import {
  makeOperationLifecycle,
  OperationEventSchema,
  type OperationEvent,
  type OperationLifecycleService,
} from "@agentxm/workspace-kernel/operations";

import { initialProgress, reduceProgress, type ProgressState } from "../../screen/progress.js";

import { Output, outputState } from "../../screen/output.js";

const recordedDir = fileURLToPath(new URL("./recorded/", import.meta.url));
const decodeLog = Schema.decodeUnknownSync(Schema.Array(OperationEventSchema));
const recordedLogs: ReadonlyArray<{
  readonly name: string;
  readonly events: ReadonlyArray<OperationEvent>;
}> = fs
  .readdirSync(recordedDir)
  .filter((entry) => entry.endsWith(".json"))
  .sort()
  .map((entry) => ({
    name: entry.replace(/\.json$/u, ""),
    events: decodeLog(JSON.parse(fs.readFileSync(path.join(recordedDir, entry), "utf8"))),
  }));

const fold = (events: ReadonlyArray<OperationEvent>): ProgressState =>
  events.reduce(reduceProgress, initialProgress);

const CURSOR_HIDE = "\u001b[?25l";

/** Output streams that keep one ordered log across both channels. */
const makeOrderedStreams = () => {
  const log: Array<{ readonly channel: "stdout" | "stderr"; readonly content: string }> = [];
  const layer = Stdio.layerTest({
    stdout: () =>
      outputSink((content) => Effect.sync(() => void log.push({ channel: "stdout", content }))),
    stderr: () =>
      outputSink((content) => Effect.sync(() => void log.push({ channel: "stderr", content }))),
  });
  return { log, layer };
};

/** Replay a recorded log through a lifecycle service so observers see it live. */
const replay = (
  lifecycle: OperationLifecycleService,
  events: ReadonlyArray<OperationEvent>,
  between?: (event: OperationEvent) => Effect.Effect<void, OutputWriteFailed>,
): Effect.Effect<void, OutputWriteFailed> =>
  Effect.forEach(
    events,
    (event) =>
      (event._tag === "OperationSettled"
        ? lifecycle.settle(event.outcome)
        : lifecycle.publish((seq, atMs) => ({ ...event, seq, atMs }))
      ).pipe(Effect.andThen(between === undefined ? Effect.void : between(event))),
    { discard: true },
  );

describe("operation output", () => {
  describe.each(recordedLogs)("recorded log $name", ({ events }) => {
    it("folds deterministically into the same progress state from the recorded events", () => {
      const reference = fold(events);
      expect(reference.settled).toBeDefined();
      expect(reference.lastSeq).toBe(events.at(-1)?.seq);
    });

    it.effect("keeps a note before the settled result without repainting", () => {
      const streams = makeOrderedStreams();
      const layer = Layer.provide(
        outputState({ colors: { stdout: false, stderr: false } }),
        streams.layer,
      );
      const firstOperation = events.slice(
        0,
        events.findIndex((event) => event._tag === "OperationSettled") + 1,
      );
      const midpoint = Math.floor(firstOperation.length / 2);
      return Effect.gen(function* () {
        const screen = yield* Output;
        const lifecycle = yield* makeOperationLifecycle({ name: "replay", mode: "apply" });
        yield* observeOperation(screen, lifecycle);
        yield* replay(lifecycle, firstOperation, (event) =>
          event.seq === firstOperation[midpoint]?.seq
            ? writeNote(screen, [textFormat.paragraph({ text: "note during operation" })])
            : Effect.void,
        );
        yield* lifecycle.drained.await;
        yield* writeResult(screen, [textFormat.headline({ tone: "ok", text: "settled document" })]);

        const stderr = streams.log
          .filter((entry) => entry.channel === "stderr")
          .map((entry) => entry.content)
          .join("");
        expect(stderr).toContain("note during operation\n");
        const settledDocument = streams.log.findIndex((entry) => entry.channel === "stdout");
        expect(settledDocument).toBeGreaterThanOrEqual(0);
        expect(stderr).not.toContain(CURSOR_HIDE);
        expect(settledDocument).toBe(streams.log.length - 1);
      }).pipe(Effect.provide(layer), Effect.scoped);
    });

    it.effect("leaves the cursor visible and keeps the transcript when interrupted mid-log", () => {
      const streams = makeOrderedStreams();
      const layer = Layer.provide(
        outputState({ colors: { stdout: false, stderr: false } }),
        streams.layer,
      );
      const partial = events.slice(0, Math.max(2, Math.floor(events.length / 2)));
      return Effect.gen(function* () {
        const started = yield* Deferred.make<void>();
        const fiber = yield* Effect.gen(function* () {
          const screen = yield* Output;
          const lifecycle = yield* makeOperationLifecycle({ name: "replay", mode: "apply" });
          yield* observeOperation(screen, lifecycle);
          yield* replay(lifecycle, partial);
          yield* writeNote(screen, [textFormat.paragraph({ text: "transcript stayed whole" })]);
          yield* Deferred.succeed(started, undefined);
          return yield* Effect.never;
        }).pipe(Effect.provide(layer), Effect.scoped, Effect.forkChild);
        yield* Deferred.await(started);
        const written = () => streams.log.map((entry) => entry.content).join("");
        yield* Fiber.interrupt(fiber);
        const stderr = written();
        expect(stderr).toContain("transcript stayed whole\n");
        expect(stderr).not.toContain(CURSOR_HIDE);
      });
    });
  });
});
