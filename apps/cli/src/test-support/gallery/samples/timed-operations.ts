import type { OperationEvent, ProgressAttempt } from "@agentxm/workspace-kernel/operations";

/** Times are offsets from the start of one operation, before playback speed is applied. */
type Step<E = OperationEvent> = E extends OperationEvent ? Omit<E, "seq"> : never;

const recording = (
  name: string,
  steps: ReadonlyArray<Step>,
  endMs: number,
  outcome: "completed" | "partial" = "completed",
): ReadonlyArray<OperationEvent> => {
  const timeline: ReadonlyArray<Step> = [
    { _tag: "OperationStarted", atMs: 0, operationId: "lab", name, mode: "apply" },
    ...steps,
    { _tag: "OperationSettled", atMs: endMs, outcome },
  ];
  return timeline.map((event, index) => ({ ...event, seq: index + 1 }));
};

const review = { unitId: "review", label: "@acme/skills/review", index: 0 };
const download = (atMs: number): Step => ({ _tag: "UnitStarted", atMs, ...review });
const finished = (atMs: number): Step => ({
  _tag: "UnitResolved",
  atMs,
  ...review,
  state: "completed",
});
const progress = (atMs: number, percent: number, attempt?: ProgressAttempt): Step => ({
  _tag: "UnitProgress",
  atMs,
  unitId: review.unitId,
  unit: "bytes",
  done: Math.round(percent * 100_000),
  total: 10_000_000,
  ...(attempt === undefined ? {} : { attempt }),
});

const first = { ...review, total: 3 };
const second = { unitId: "triage", label: "@acme/skills/triage", index: 1, total: 3 };
const third = { unitId: "release", label: "@acme/skills/release", index: 2, total: 3 };

export const timedRecordings = {
  "fast-success": recording("Download skill", [download(0), finished(300)], 300),
  "slow-startup": recording(
    "Download skill",
    [download(5_000), progress(5_500, 50), progress(6_000, 100), finished(6_000)],
    6_000,
  ),
  "unknown-duration": recording(
    "Check workspace",
    [{ _tag: "PhaseStarted", atMs: 0, phase: "validation" }],
    20_000,
  ),
  "measurable-progress": recording(
    "Download skill",
    [
      download(0),
      ...Array.from({ length: 30 }, (_, index) =>
        progress((index + 1) * 1_000, ((index + 1) * 100) / 30),
      ),
      finished(30_000),
    ],
    30_000,
  ),
  "stalled-work": recording(
    "Download skill",
    [
      download(0),
      progress(400, 20),
      progress(800, 40),
      progress(1_200, 60),
      progress(16_200, 80),
      progress(17_000, 100),
      finished(17_000),
    ],
    17_000,
  ),
  retry: recording(
    "Download skill",
    [
      download(0),
      progress(500, 20, { n: 1, of: 3 }),
      {
        _tag: "Waiting",
        atMs: 2_000,
        blockingClass: "external-blocked",
        subject: review.unitId,
        detail: "Registry request timed out",
      },
      { _tag: "WaitEnded", atMs: 5_000, subject: review.unitId },
      progress(5_000, 0, { n: 2, of: 3 }),
      progress(6_000, 100, { n: 2, of: 3 }),
      finished(6_000),
    ],
    6_000,
  ),
  contention: recording(
    "Install skill",
    [
      {
        _tag: "Waiting",
        atMs: 200,
        blockingClass: "resource-conflict",
        subject: "workspace-transition",
        detail: "axm sync (pid 4122)",
      },
      { _tag: "WaitEnded", atMs: 8_200, subject: "workspace-transition" },
      { _tag: "PhaseStarted", atMs: 8_200, phase: "apply" },
      { _tag: "UnitStarted", atMs: 8_200, ...review },
      { _tag: "UnitResolved", atMs: 9_200, ...review, state: "committed" },
    ],
    9_200,
  ),
  "partial-failure": recording(
    "Update skills",
    [
      { _tag: "PhaseStarted", atMs: 0, phase: "apply" },
      { _tag: "UnitStarted", atMs: 0, ...first },
      { _tag: "UnitStarted", atMs: 100, ...second },
      { _tag: "UnitStarted", atMs: 200, ...third },
      { _tag: "UnitResolved", atMs: 1_000, ...first, state: "committed" },
      {
        _tag: "UnitResolved",
        atMs: 3_000,
        ...second,
        state: "failed",
        failure: { category: "timeout", detail: "Registry timeout resolving @acme/skills/triage." },
      },
      { _tag: "UnitResolved", atMs: 5_000, ...third, state: "committed" },
    ],
    5_000,
    "partial",
  ),
};
