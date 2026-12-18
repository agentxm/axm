/** Semantic narration shared by terminals and pipes; measurements stay transient. */
import type { OperationPresentation } from "@agentxm/workspace-kernel/operations";
import * as textFormat from "./paint-text.js";
import { type Lines, type Tone } from "./doc.js";
import { factParts } from "./docs.js";
import { capitalized, duration } from "./grammar.js";
import {
  phaseLabel,
  progressMeasure,
  retryAttempt,
  settledOutcomeTone,
  systemWaitStatus,
  unitState,
} from "./phrases.js";
import type { ProgressState, ProgressUnitState } from "./progress.js";

const incomplete = (unit: ProgressUnitState): boolean =>
  unit.failure !== undefined ||
  unit.status === "failed" ||
  unit.status === "rolled-back" ||
  unit.status === "blocked" ||
  unit.status === "cancelled" ||
  unit.status === "interrupted";

const phaseConclusion = (
  state: ProgressState,
  next: ProgressState,
  presentation?: OperationPresentation,
): Lines => {
  if (state.phase === undefined) return [];
  const units = state.units.filter((unit) => unit.phase === state.phase);
  const problems = units.filter(incomplete).length;
  const running = units.some((unit) => unit.status === "running");
  const stopped = next.settled?.outcome === "interrupted" || next.settled?.outcome === "cancelled";
  const unsuccessful =
    next.settled !== undefined && settledOutcomeTone(next.settled.outcome) !== "ok";
  const activity = phaseLabel(state.phase, presentation);
  return [
    textFormat.headline({
      tone: problems > 0 || unsuccessful ? "warn" : running ? "info" : "ok",
      text: stopped
        ? `${capitalized(activity)} stopped`
        : unsuccessful || problems > 0
          ? `Could not finish ${activity}`
          : running
            ? `Still ${activity}`
            : `Finished ${activity}`,
      aside: factParts([
        units.length === 0
          ? undefined
          : `${String(units.length)} work ${units.length === 1 ? "item" : "items"}`,
        problems === 0 ? undefined : `${String(problems)} did not complete as planned`,
      ]),
    }),
  ];
};

const waitText = (wait: ProgressState["waiting"][number]): string =>
  wait.blockingClass === "resource-conflict" && wait.detail.length > 0
    ? `Waiting for the workspace held by ${wait.detail}`
    : `${systemWaitStatus(wait.blockingClass)}${wait.detail.length === 0 ? "" : `: ${wait.detail}`}`;

const failureKey = (unit: ProgressUnitState) => {
  const failure = unit.failure;
  if (failure === undefined) return undefined;
  const detail = unit.label.startsWith("@")
    ? failure.detail.replaceAll(unit.label, "<extension>")
    : failure.detail;
  return JSON.stringify([unit.status, failure.category, detail]);
};

/** Continuous activity details are not promised permanent per-unit results. */
export const progressActivity = (
  state: ProgressState,
  elapsedMs: number,
  presentation?: OperationPresentation,
): Lines => {
  if (state.settled !== undefined || state.operation === undefined) return [];
  const time = duration(elapsedMs);
  const wait = state.waiting.at(-1);
  if (wait !== undefined) {
    return [textFormat.paragraph({ text: [waitText(wait), time].filter(Boolean).join(", ") })];
  }
  const current = state.units.filter((item) => item.phase === state.phase);
  const unit = current.filter((item) => item.status === "running").at(-1);
  const phaseUnits = current.filter((item) => item.parentId === undefined);
  const total = phaseUnits[0]?.total;
  const finished = phaseUnits.filter((item) => item.status !== "running").length;
  const failed = phaseUnits.filter(incomplete).length;
  const count =
    finished > 0 &&
    total !== undefined &&
    phaseUnits.every((item) => item.total === total) &&
    phaseUnits.length <= total
      ? `${String(finished)} of ${String(total)} finished${failed === 0 ? "" : `, ${String(failed)} unsuccessful`}`
      : undefined;
  const activity =
    state.phase === undefined || state.phase === "apply"
      ? state.operation.name
      : capitalized(phaseLabel(state.phase, presentation));
  const retry = unit?.attempt === undefined ? undefined : retryAttempt(unit.attempt);
  const measure = unit?.measure === undefined ? undefined : progressMeasure(unit.measure);
  const text = [
    activity,
    retry ?? count,
    unit?.label,
    retry === undefined && count === undefined ? measure : undefined,
    time,
  ]
    .filter(Boolean)
    .join(", ");
  return [textFormat.paragraph({ text })];
};

export const progressTransitionDoc = (
  previous: ProgressState | undefined,
  next: ProgressState,
  options: {
    readonly presentation?: OperationPresentation | undefined;
    readonly detailed?: boolean | undefined;
    readonly quiet?: boolean | undefined;
  } = {},
): Lines => {
  const doc: Array<Lines[number]> = [];
  const settledNow = next.settled !== undefined && previous?.settled === undefined;
  if (!options.quiet) {
    if (options.detailed && next.operation !== undefined && previous?.operation === undefined) {
      doc.push(textFormat.headline({ tone: "info", text: next.operation.name }));
    }
    if (
      options.detailed &&
      previous?.phase !== undefined &&
      (next.phase !== previous.phase || settledNow)
    ) {
      doc.push(...phaseConclusion(previous, next, options.presentation));
    }
    if (next.phase === "restoration" && next.phase !== previous?.phase && !settledNow) {
      doc.push(textFormat.headline({ tone: "warn", text: capitalized(phaseLabel("restoration")) }));
    }
  }
  const priorUnits = new Map(previous?.units.map((unit) => [unit.id, unit]));
  const reported = new Map<string, string>();
  for (const unit of next.units) {
    const prior = priorUnits.get(unit.id);
    const key = failureKey(unit);
    const previousLabel = key === undefined ? undefined : reported.get(key);
    if (key !== undefined && previousLabel === undefined) reported.set(key, unit.label);
    if (unit.status !== "running" && unit.status !== "completed" && unit.status !== prior?.status) {
      // A failed unit without a reported reason defers to the operation's final error.
      if (unit.status === "failed" && unit.failure === undefined && !options.detailed) continue;
      if (incomplete(unit)) {
        const tone: Tone = unit.status === "failed" ? "error" : "warn";
        if (previousLabel !== undefined && !options.detailed) {
          doc.push(
            textFormat.headline({
              tone,
              text: `${unit.label}: ${unitState(unit.status)} for the same reason as ${previousLabel}`,
            }),
          );
          continue;
        }
        doc.push(
          textFormat.callout({
            tone,
            title: `${unit.label}: ${unitState(unit.status)}`,
            children:
              unit.failure === undefined
                ? []
                : [textFormat.paragraph({ text: unit.failure.detail })],
          }),
        );
      }
    }
    const retry = unit.attempt === undefined ? undefined : retryAttempt(unit.attempt);
    if (!options.quiet && retry !== undefined && unit.attempt?.n !== prior?.attempt?.n) {
      doc.push(textFormat.headline({ tone: "info", text: `${unit.label}: ${retry}` }));
    }
  }
  if (!options.quiet) {
    for (const wait of next.waiting) {
      if (wait.blockingClass === "human-required") continue;
      if (
        previous?.waiting.some(
          (known) => known.subject === wait.subject && known.detail === wait.detail,
        )
      )
        continue;
      doc.push(
        textFormat.headline({
          tone: "warn",
          text: waitText(wait),
        }),
      );
    }
    for (const wait of previous?.waiting ?? []) {
      if (wait.blockingClass === "human-required") continue;
      if (!next.waiting.some((known) => known.subject === wait.subject)) {
        doc.push(
          textFormat.headline({
            tone: "info",
            text: `Wait ended${wait.detail.length === 0 ? "" : `: ${wait.detail}`}`,
          }),
        );
      }
    }
  }
  // The typed feature result owns the operation verdict. A successful Effect
  // can carry a failed or indeterminate product assessment, so do not infer it.
  return doc;
};
