import { describe, expect, it } from "vitest";
import * as Schema from "effect/Schema";

import { OperationEventSchema, type OperationEvent } from "@agentxm/workspace-kernel/operations";

import { progressActivity } from "./progress-view.js";
import { paintText } from "./paint-text.js";
import { ProgressEventSchema, progressEvent } from "./machine-events.js";
import { initialProgress, reduceProgress, type ProgressState } from "./progress.js";

const decodeProgressEvent = Schema.decodeUnknownSync(ProgressEventSchema);
const encodeOperationEvent = Schema.encodeSync(OperationEventSchema);
const decodeOperationEvent = Schema.decodeUnknownSync(OperationEventSchema);

/** One extension downloading, so a row exists for a retry to be reported on. */
const downloading: ReadonlyArray<OperationEvent> = [
  {
    _tag: "OperationStarted",
    seq: 1,
    atMs: 1_000,
    operationId: "operation-1",
    name: "Install skill",
    mode: "apply",
  },
  { _tag: "PhaseStarted", seq: 2, atMs: 1_001, phase: "apply" },
  {
    _tag: "UnitStarted",
    seq: 3,
    atMs: 1_002,
    unitId: "skill:code-review",
    label: "code-review",
    index: 0,
    total: 1,
  },
];

const progressOn = (
  seq: number,
  done: number,
  attempt?: { readonly n: number; readonly of: number },
): OperationEvent => ({
  _tag: "UnitProgress",
  seq,
  atMs: 1_000 + seq,
  unitId: "skill:code-review",
  done,
  total: 2_000_000,
  unit: "bytes",
  ...(attempt === undefined ? {} : { attempt }),
});

const fold = (events: ReadonlyArray<OperationEvent>): ProgressState =>
  events.reduce(reduceProgress, initialProgress);

const detail = (state: ProgressState): string => {
  return paintText(progressActivity(state, 1000), { width: "unbounded", colors: false }).join("\n");
};

describe("A retried unit names the attempt in flight", () => {
  it("carries the attempt and the attempt limit through the published schema", () => {
    const event = progressOn(4, 0, { n: 2, of: 3 });
    const encoded = encodeOperationEvent(event);
    expect(decodeOperationEvent(encoded)).toEqual(event);

    const machine = decodeProgressEvent(JSON.parse(JSON.stringify(progressEvent(event))));
    expect(machine.event).toEqual(event);
  });

  it("names the retry in the active detail in place of the measurement", () => {
    const retry = fold([...downloading, progressOn(4, 0, { n: 2, of: 3 })]);
    expect(detail(retry)).toContain("retry 2 of 3");
    expect(detail(retry)).not.toContain("0 B");
    expect(detail(reduceProgress(retry, progressOn(5, 100, { n: 2, of: 3 })))).toContain(
      "100 B / 2 MB",
    );
  });

  it("names no retry while the first attempt runs", () => {
    expect(detail(fold([...downloading, progressOn(4, 512_000, { n: 1, of: 3 })]))).toContain(
      "512 KB / 2 MB",
    );
    expect(detail(fold([...downloading, progressOn(4, 512_000)]))).toContain("512 KB / 2 MB");
  });

  it("stops naming a retry once a later attempt reports without one", () => {
    const state = fold([
      ...downloading,
      progressOn(4, 0, { n: 2, of: 3 }),
      progressOn(5, 1_000_000),
    ]);
    expect(detail(state)).toContain("1 / 2 MB");
    expect(detail(state)).not.toContain("retry");
  });
});
