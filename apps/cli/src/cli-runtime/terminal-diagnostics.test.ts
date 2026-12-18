import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import {
  OperationJournal,
  makeOperationJournal,
  recordOperationJournal,
} from "@agentxm/workspace-kernel/operations";
import * as TestClock from "effect/testing/TestClock";
import type { TelemetryFailureReport } from "../telemetry/payloads.js";
import {
  DIAGNOSTIC_LIMITS,
  makeTerminalDiagnostics,
  prepareTerminalFailure,
  TerminalDiagnostics,
  writeLocalFailureRecord,
} from "./terminal-diagnostics.js";

const EVENT_ID = "00000000-0000-4000-8000-000000000001";
const failure: TelemetryFailureReport = {
  kind: "registry.response-decode",
  operation: "publish.upload",
  phase: "command",
  category: "internal",
  errorClass: "internal",
  handled: true,
};

describe("terminal diagnostics", () => {
  it.effect("measures terminal history on the journal clock across a wall clock correction", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(10_000);
      yield* recordOperationJournal({
        name: "Publish",
        description: Option.none(),
        mode: "apply",
        atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
        plannedUnits: [],
        phase: "apply",
        startedUnitIds: [],
        completedSteps: [],
        restoresOnFailure: false,
      });
      yield* TestClock.setTime(0);
      yield* TestClock.adjust("250 millis");
      const record = Option.getOrThrow(yield* prepareTerminalFailure(failure));
      expect(record.failure.history).toEqual([
        { operation: "workspace.apply", outcome: "started", elapsedMs: 0 },
        { operation: "publish.upload", outcome: "failed", elapsedMs: 250 },
      ]);
    }).pipe(
      Effect.provideServiceEffect(OperationJournal, makeOperationJournal),
      Effect.provideServiceEffect(
        TerminalDiagnostics,
        makeTerminalDiagnostics({ eventIdFactory: () => EVENT_ID }),
      ),
    ),
  );

  it.effect("retains redacted original causes from a mixed aggregate and terminates cycles", () =>
    Effect.gen(function* () {
      const secret = "SYNTHETIC_CREDENTIAL_74";
      const first = Object.assign(new Error(`provider returned ${secret}`), {
        metadata: { accessToken: secret },
      });
      const second = new TypeError("local implementation failure");
      const causes: Array<unknown> = [first, second];
      causes.push(causes);
      const diagnostics = yield* makeTerminalDiagnostics({ eventIdFactory: () => EVENT_ID });
      const record = yield* diagnostics.prepare(failure, new Error("batch", { cause: causes }));
      expect(record.causes.some((entry) => entry.message === "local implementation failure")).toBe(
        true,
      );
      expect(JSON.stringify(record.causes)).not.toContain(secret);
      expect(record.causes.length).toBeLessThanOrEqual(16);
    }),
  );

  it.effect("redacts known credentials and tolerates storage and serialization defects", () =>
    Effect.gen(function* () {
      const diagnostics = yield* makeTerminalDiagnostics({
        eventIdFactory: () => EVENT_ID,
        write: () => Effect.die(new Error("disk unavailable")),
      });
      const record = yield* diagnostics.prepare(
        failure,
        new Error("token SYNTHETIC_CREDENTIAL_74"),
        { accessToken: "SYNTHETIC_CREDENTIAL_74" },
      );
      expect(JSON.stringify(record.causes)).not.toContain("SYNTHETIC_CREDENTIAL_74");
      const throwingCause = {
        get message(): string {
          throw new Error("bad accessor");
        },
      };
      const uninspectable = yield* diagnostics.prepare(failure, throwingCause);
      expect(uninspectable.eventId).toBe(EVENT_ID);
    }),
  );

  it.effect(
    "writes bounded atomic files with restricted permissions and removes only its own expired records",
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const directory = yield* fs.makeTempDirectoryScoped();
          const oldName = "00000000-0000-4000-8000-000000000002.json";
          const old = path.join(directory, oldName);
          yield* fs.writeFileString(old, "{}", { mode: 0o600 });
          yield* fs.utimes(old, 0, 0);
          yield* TestClock.setTime(DIAGNOSTIC_LIMITS.ageMillis + 1);
          yield* fs.writeFileString(path.join(directory, "unrelated.json"), "keep");
          const diagnostics = yield* makeTerminalDiagnostics({ eventIdFactory: () => EVENT_ID });
          const cause = new Error("x".repeat(100000));
          const record = yield* diagnostics.prepare(
            failure,
            Array.from({ length: 30 }, () => cause),
          );
          yield* writeLocalFailureRecord(record, directory);
          const names = yield* fs.readDirectory(directory);
          expect(names.sort()).toEqual([`${EVENT_ID}.json`, "unrelated.json"]);
          const stat = yield* fs.stat(path.join(directory, `${EVENT_ID}.json`));
          expect(Number(stat.size)).toBeLessThanOrEqual(DIAGNOSTIC_LIMITS.bytes);
          if (process.platform !== "win32") {
            expect(stat.mode & 0o777).toBe(0o600);
            expect((yield* fs.stat(directory)).mode & 0o777).toBe(0o700);
          }
          expect(
            JSON.parse(yield* fs.readFileString(path.join(directory, `${EVENT_ID}.json`))),
          ).toMatchObject({ eventId: EVENT_ID, failure: { operation: "publish.upload" } });
        }),
      ).pipe(Effect.provide(NodeServices.layer)),
  );
});
