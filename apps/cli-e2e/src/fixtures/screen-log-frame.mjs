import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as NodeTerminal from "@effect/platform-node/NodeTerminal";

import { Prompt } from "effect/cli";
import {
  Output,
  cliOutput,
  observeOperation,
  writeNote,
  writeResult,
  paragraphDoc,
  ask,
  ScreenLoggerLive,
} from "../../../cli/dist/src/screen/index.js";
import {
  makeOperationLifecycle,
  observeUnit,
  OperationLifecycle,
} from "../../../../packages/core/workspace-kernel/dist/src/operations/index.js";

const screenLayer = Layer.provide(cliOutput(false), NodeTerminal.layer);
const loggerLayer = Layer.provide(ScreenLoggerLive("normal"), screenLayer);

const program = Effect.gen(function* () {
  const screen = yield* Output;
  const lifecycle = yield* makeOperationLifecycle({ name: "Frame task", mode: "apply" });
  yield* observeOperation(screen, lifecycle);
  yield* lifecycle.publish((seq, atMs) => ({
    _tag: "OperationStarted",
    seq,
    atMs,
    operationId: lifecycle.operationId,
    name: "Frame task",
    mode: "apply",
  }));
  yield* lifecycle.publish((seq, atMs) => ({
    _tag: "PhaseStarted",
    seq,
    atMs,
    phase: "resolution",
  }));
  for (let index = 0; index < 16; index += 1) {
    yield* writeNote(screen, paragraphDoc(`Committed context ${index}`));
  }
  yield* observeUnit(
    { id: "frame-unit", label: "Running frame task" },
    Effect.logWarning("warning stayed whole").pipe(Effect.andThen(Effect.sleep("250 millis"))),
  ).pipe(Effect.provideService(OperationLifecycle, lifecycle));
  if (process.argv[2] === "question") {
    const message = "Keep these changes?";
    const answer = yield* ask(screen, Prompt.Confirm({ message }), { message }).pipe(Effect.result);
    if (answer._tag === "Failure")
      yield* writeNote(screen, paragraphDoc("Question could not continue"));
  }
  yield* lifecycle.settle("completed");
  yield* lifecycle.drained.await;
  yield* writeResult(screen, paragraphDoc("Frame result complete"));
}).pipe(Effect.provide(Layer.merge(screenLayer, loggerLayer)), Effect.scoped);

await Effect.runPromise(program);
