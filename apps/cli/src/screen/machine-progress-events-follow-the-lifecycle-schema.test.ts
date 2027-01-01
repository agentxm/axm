import { PlanWireDocumentSchema } from "../test-support/plan-wire-document.js";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import {
  type OperationEvent,
  OperationEventSchema,
  OperationModeSchema,
  OperationPhaseSchema,
  SettledOutcomeSchema,
} from "@agentxm/workspace-kernel/operations";
import { encodeMachineEvent, progressEvent } from "./machine-events.js";
import { MachineEventSchema } from "../machine-output-api.js";
import { HELP_TOPICS } from "../__generated__/help-topics.js";
import { handleList as handleRootList } from "../root/list/command.js";
import { handleList as handleSkillsList } from "../root/skills/list.js";
import { handleInstall } from "../root/install/handler.js";
import { handleUpdate } from "../root/update/handler.js";
import { handleSync } from "../root/sync/handler.js";

import { makeSpecWorkspace, writeLocalSkillPackage } from "../test-support/install-harness.js";
import type { RecordedWrite } from "../test-support/screen-harness.js";

const decodeMachineEvent = Schema.decodeUnknownEffect(MachineEventSchema);
const decodeOperationEvent = Schema.decodeUnknownEffect(OperationEventSchema);
const encodeOperationEvent = Schema.encodeEffect(OperationEventSchema);
const decodeDocument = Schema.decodeUnknownEffect(PlanWireDocumentSchema);

const machineWorkspace = Effect.gen(function* () {
  const workspace = yield* Effect.acquireRelease(
    Effect.sync(() => makeSpecWorkspace({ screen: { kind: "machine" }, flags: { json: true } })),
    (fixture) => Effect.sync(fixture.cleanup),
  );
  if (workspace.streams === undefined) return yield* Effect.die("Expected recording streams");
  return { root: workspace.root, provide: workspace.provide, log: workspace.streams.log };
});

const installSkill = Effect.gen(function* () {
  const workspace = yield* machineWorkspace;
  const skillPackage = writeLocalSkillPackage(workspace.root, { name: "code-review" });
  yield* workspace.provide(
    handleInstall({
      type: Option.none(),
      source: Option.some(skillPackage),
      selectors: {},
      all: true,
      preview: false,
      bind: [],
      bindEnv: [],
      localName: Option.none(),
      bundled: false,
    }),
  );
  return workspace;
});

/** Decode every stderr line before selecting progress, retaining the order across streams. */
const readLifecycle = Effect.fnUntraced(function* (log: ReadonlyArray<RecordedWrite>) {
  const results = log.filter((entry) => entry.channel === "stdout");
  expect(results, "one result on stdout").toHaveLength(1);
  const resultIndex = log.findIndex((entry) => entry.channel === "stdout");
  const events: OperationEvent[] = [];
  for (const [index, entry] of log.entries()) {
    if (entry.channel !== "stderr") continue;
    for (const line of entry.content.split("\n")) {
      if (line.length === 0) continue;
      const message = yield* decodeMachineEvent(JSON.parse(line));
      if (message.type !== "progress") continue;
      const { event } = message;
      expect(index, `${event._tag} must precede stdout`).toBeLessThan(resultIndex);
      const previous = events.at(-1);
      if (previous !== undefined) {
        expect(event.seq, `${event._tag} sequence after ${previous._tag}`).toBeGreaterThan(
          previous.seq,
        );
      }
      events.push(event);
    }
  }

  expect(events.filter((event) => event._tag === "OperationStarted")).toHaveLength(1);
  expect(events.filter((event) => event._tag === "OperationSettled")).toHaveLength(1);
  const result: unknown = JSON.parse(results[0]?.content ?? "");
  return { events, result };
});

const readPlan = Effect.fnUntraced(function* (log: ReadonlyArray<RecordedWrite>) {
  const { events, result } = yield* readLifecycle(log);
  const document = yield* decodeDocument(result);
  expect(events[0]).toMatchObject({ _tag: "OperationStarted", mode: "apply" });
  expect(events.at(-1)).toMatchObject({ _tag: "OperationSettled", outcome: document.outcome });
  return { events, document };
});

describe("Machine progress event contract", () => {
  it("publishes exactly the lifecycle enum values in schema order", () => {
    const help = HELP_TOPICS["machine-output"];
    for (const row of [
      { field: "OperationStarted.mode", values: OperationModeSchema.literals },
      { field: "PhaseStarted.phase", values: OperationPhaseSchema.literals },
      { field: "OperationSettled.outcome", values: SettledOutcomeSchema.literals },
    ]) {
      const line = help
        .split("\n")
        .find((entry) => entry.split("|")[1]?.trim() === `\`${row.field}\``);
      expect(line).toBeDefined();
      const cells = line?.split("|");
      const values = [...(cells?.[2] ?? "").matchAll(/`([^`]+)`/gu)].map((match) => match[1]);
      expect(values).toEqual(row.values);
    }
  });

  it.effect(
    "the public stderr schema accepts all five event types and refuses an unknown type",
    () =>
      Effect.gen(function* () {
        for (const event of [
          {
            type: "progress",
            event: {
              _tag: "OperationStarted",
              operationId: "query",
              name: "List",
              mode: "query",
              seq: 1,
              atMs: 1_000,
            },
          },
          { type: "log", level: "info", message: "Information" },
          { type: "error", code: "network", message: "Connection refused" },
          { type: "suggestion", description: "Try again", cmd: "axm list" },
          { type: "instruction", message: "Complete sign-in" },
        ]) {
          expect(yield* decodeMachineEvent(event)).toEqual(event);
        }
        expect(
          yield* Effect.result(decodeMachineEvent({ type: "unknown", message: "Unsupported" })),
        ).toHaveProperty("_tag", "Failure");
      }),
  );

  for (const route of ["root list", "typed list"] as const) {
    it.effect(`${route} starts in query mode and completes once before its result`, () =>
      Effect.gen(function* () {
        const { provide, log } = yield* machineWorkspace;
        if (route === "root list") {
          yield* provide(
            handleRootList({
              types: [],
              outdated: false,
              deprecated: false,
              archived: false,
            }),
          );
        } else {
          yield* provide(handleSkillsList());
        }
        const { events, result } = yield* readLifecycle(log);
        expect(events[0]).toMatchObject({ _tag: "OperationStarted", mode: "query" });
        expect(events.at(-1)).toMatchObject({ _tag: "OperationSettled", outcome: "completed" });
        expect(result).toMatchObject({ mode: "query", outcome: "completed" });
      }),
    );
  }

  it.effect("a failed unit retains its category and detail through the machine writer", () =>
    Effect.gen(function* () {
      const failed = {
        _tag: "UnitResolved",
        seq: 9,
        atMs: 1_000,
        unitId: "skill:code-review",
        label: "code-review",
        state: "failed",
        index: 0,
        total: 1,
        failure: { category: "network", detail: "The registry refused the request." },
      } satisfies OperationEvent;
      const encoded = yield* encodeOperationEvent(failed);
      expect(yield* decodeOperationEvent(encoded)).toEqual(failed);
      const line = encodeMachineEvent(progressEvent(failed));
      expect(yield* decodeMachineEvent(JSON.parse(line))).toEqual({
        type: "progress",
        event: failed,
      });
    }),
  );

  it.effect(
    "install events round-trip and resolve units without failures before the applied result",
    () =>
      Effect.gen(function* () {
        const { log } = yield* installSkill;
        const { events, document } = yield* readPlan(log);
        expect(document.outcome).toBe("applied");
        for (const event of events) {
          expect(yield* decodeOperationEvent(yield* encodeOperationEvent(event))).toEqual(event);
        }
        const units = events.filter((event) => event._tag === "UnitResolved");
        expect(units.length).toBeGreaterThan(0);
        for (const unit of units) {
          expect(unit.state, unit.unitId).not.toBe("failed");
          expect(unit.failure, unit.unitId).toBeUndefined();
        }
      }),
  );

  it.effect("configured update has one ordered lifecycle and one result", () =>
    Effect.gen(function* () {
      const { provide, log } = yield* installSkill;
      log.splice(0);
      yield* provide(handleUpdate({ source: Option.none(), reinstall: false, preview: false }));
      const { events } = yield* readPlan(log);
      expect(events.find((event) => event._tag === "PhaseStarted")).toMatchObject({
        phase: "resolution",
      });
      expect(events).toContainEqual(
        expect.objectContaining({ _tag: "UnitStarted", unitId: "configured-update:skill" }),
      );
    }),
  );

  it.effect("sync settles once before one result document", () =>
    Effect.gen(function* () {
      const { provide, log } = yield* machineWorkspace;
      yield* provide(handleSync({ preview: false }));
      yield* readPlan(log);
    }),
  );
});
