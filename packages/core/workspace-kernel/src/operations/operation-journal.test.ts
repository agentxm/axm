import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as TestClock from "effect/testing/TestClock";

import {
  OperationJournal,
  getOperationJournal,
  makeOperationJournal,
  recordJournalPhase,
  recordOperationJournal,
} from "./index.js";

it.effect("records phase history in whole elapsed milliseconds across wall clock corrections", () =>
  Effect.gen(function* () {
    yield* TestClock.setTime(1_000);
    yield* recordOperationJournal({
      name: "Sync workspace",
      description: Option.none(),
      mode: "apply",
      atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
      plannedUnits: [],
      phase: "planning",
      startedUnitIds: [],
      completedSteps: [],
      restoresOnFailure: true,
    });
    yield* TestClock.setTime(0);
    yield* TestClock.adjust("1500 micros");
    yield* recordJournalPhase("apply");
    yield* TestClock.adjust("500 micros");
    yield* recordJournalPhase("verification");

    expect(Option.getOrThrow(yield* getOperationJournal).transitions).toEqual([
      { phase: "planning", elapsedMs: 0 },
      { phase: "apply", elapsedMs: 1 },
      { phase: "verification", elapsedMs: 2 },
    ]);
  }).pipe(Effect.provideServiceEffect(OperationJournal, makeOperationJournal)),
);
