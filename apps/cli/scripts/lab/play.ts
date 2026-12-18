import {
  checkDelivery,
  observeOperation,
  paragraphDoc,
  writeNote,
} from "../../src/screen/index.js";
/** Replay a recorded lifecycle through the CLI's progress observer. */
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import {
  OperationEventSchema,
  makeOperationLifecycle,
  operationPresentation,
  type OperationEvent,
} from "@agentxm/workspace-kernel/operations";

import { Output, cliOutput } from "../../src/screen/output.js";
import { duration } from "../../src/screen/grammar.js";
import { liveUpdateRecording } from "../../src/test-support/gallery/samples/operation-stress.js";
import { installVerb, updateVerb } from "../../src/test-support/gallery/samples/builders.js";
import { timedRecordings } from "../../src/test-support/gallery/samples/timed-operations.js";

/** The gap between events of a log that records none, at speed 1. */
const EVEN_GAP_MS = 400;

const decodeLog = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Array(OperationEventSchema)),
);

export const recordingKind = (name: string) =>
  Object.hasOwn(timedRecordings, name) || name === "live-update"
    ? "synthetic timeline"
    : "recorded log · artificial spacing";

/** Timed examples and captured logs share the same lifecycle observer. */
export const recordings = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* path.fromFileUrl(
    new URL("../../src/test-support/conformance/recorded/", import.meta.url),
  );
  const files = (yield* fs.readDirectory(directory))
    .filter((file) => file.endsWith(".json"))
    .sort();
  const recorded = yield* Effect.forEach(files, (file) =>
    fs.readFileString(path.join(directory, file)).pipe(
      Effect.flatMap(decodeLog),
      Effect.map((events) => [path.basename(file, ".json"), events] as const),
    ),
  );
  return new Map<string, ReadonlyArray<OperationEvent>>([
    ...Object.entries(timedRecordings),
    ["live-update", liveUpdateRecording],
    ...recorded,
  ]);
});

/** A log split into its operations, each from its start through its settlement. */
const operationsOf = (
  events: ReadonlyArray<OperationEvent>,
): ReadonlyArray<ReadonlyArray<OperationEvent>> => {
  const operations: Array<Array<OperationEvent>> = [];
  for (const event of events) {
    if (event._tag === "OperationStarted" || operations.length === 0) operations.push([]);
    operations.at(-1)?.push(event);
  }
  return operations;
};

const gapsOf = (events: ReadonlyArray<OperationEvent>): ReadonlyArray<number> => {
  const timed = events.some((event, index) => index > 0 && event.atMs !== events[index - 1]?.atMs);
  return events.map((event, index) =>
    index === 0
      ? 0
      : timed
        ? Math.max(0, event.atMs - (events[index - 1]?.atMs ?? event.atMs))
        : EVEN_GAP_MS,
  );
};

export const playbackDuration = (events: ReadonlyArray<OperationEvent>, speed: number) =>
  duration(
    operationsOf(events)
      .flatMap(gapsOf)
      .reduce((sum, gap) => sum + gap, 0) / speed,
  );

/** Replay one recording through the screen at `speed`. */
export const playRecording = (name: string, events: ReadonlyArray<OperationEvent>, speed: number) =>
  Effect.gen(function* () {
    const screen = yield* Output;
    const operations = operationsOf(events);
    yield* writeNote(
      screen,
      paragraphDoc(
        `Replay events only · ${recordingKind(name)} · ${name} at ${String(speed)}x (about ${playbackDuration(events, speed)})`,
      ),
    );
    for (const [index, operation] of operations.entries()) {
      const started = operation.find((event) => event._tag === "OperationStarted");
      const settled = operation.find((event) => event._tag === "OperationSettled");
      yield* writeNote(
        screen,
        paragraphDoc(
          `Operation ${String(index + 1)} of ${String(operations.length)}   ${started?.name ?? name} (${started?.mode ?? "mode unknown"})`,
        ),
      );
      const lifecycle = yield* makeOperationLifecycle({
        name: started?._tag === "OperationStarted" ? started.name : name,
        mode: started?._tag === "OperationStarted" ? started.mode : "apply",
      });
      const gaps = gapsOf(operation);
      yield* Effect.scoped(
        Effect.gen(function* () {
          const presentation =
            name === "live-update" || name === "partial-failure"
              ? operationPresentation(updateVerb)
              : Object.hasOwn(timedRecordings, name)
                ? operationPresentation(installVerb)
                : undefined;
          yield* observeOperation(screen, lifecycle, presentation);
          for (const [index, event] of operation.entries()) {
            const gap = gaps[index] ?? 0;
            if (gap > 0) yield* Effect.sleep(Duration.millis(gap / speed));
            if (event._tag === "OperationSettled") yield* lifecycle.settle(event.outcome);
            else yield* lifecycle.publish((seq, atMs) => ({ ...event, seq, atMs }));
          }
          // A log cut before its operation settled still ends, so the region is released.
          yield* lifecycle.settle("completed");
          yield* lifecycle.drained.await;
        }),
      );
      yield* writeNote(
        screen,
        paragraphDoc(
          settled === undefined
            ? "Recording ends before settlement."
            : `Recorded outcome   ${settled.outcome}`,
        ),
      );
    }
    const example =
      name === "live-update"
        ? "view ref-update--partial"
        : name === "install-failed"
          ? "scenario error"
          : name === "install-preview"
            ? "scenario preview"
            : name === "install-apply"
              ? "scenario apply"
              : undefined;
    yield* writeNote(
      screen,
      paragraphDoc(
        "The recording contains progress only." +
          (example === undefined
            ? ""
            : ` For a separate result example, run pnpm run lab ${example}`),
      ),
    );
    yield* checkDelivery(screen);
  }).pipe(Effect.provide(cliOutput(false)));
