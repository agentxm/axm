/** Semantic narration shared by terminals and pipes; measurements stay transient. */
import type { OperationPresentation } from "@agentxm/workspace-kernel/operations";
import * as textFormat from "./paint-text.js";
import { plain, type Lines, type Text, type Tone } from "./doc.js";
import { displayWidth, truncateLine } from "./width.js";
import { asciiGlyphs, type Glyphs } from "./glyphs.js";
import { paintValue, resolveStyle, type PaintStyle } from "./paint-kit.js";
import { factParts } from "./docs.js";
import { extensionName } from "./identity.js";
import { capitalized, count, duration } from "./grammar.js";
import {
  phaseLabel,
  progressMeasure,
  retryAttempt,
  settledOutcomeTone,
  systemWaitStatus,
  unitState,
} from "./phrases.js";
import {
  activeLeaves,
  activeUnit,
  type ActivitySample,
  type ProgressState,
  type ProgressUnitState,
} from "./progress.js";

const incomplete = (unit: ProgressUnitState): boolean =>
  unit.failure !== undefined ||
  unit.status === "failed" ||
  unit.status === "rolled-back" ||
  unit.status === "blocked" ||
  unit.status === "cancelled" ||
  unit.status === "interrupted";

const phaseItems = (state: ProgressState) =>
  state.units.filter((item) => item.phase === state.phase && item.parentId === undefined);

const phaseConclusion = (
  state: ProgressState,
  next: ProgressState,
  presentation?: OperationPresentation,
): Lines => {
  if (state.phase === undefined) return [];
  const units = phaseItems(state);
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
        units.length === 0 ? undefined : count(units.length, "item"),
        problems === 0 ? undefined : `${String(problems)} unfinished`,
      ]),
    }),
  ];
};

const waitLine = (wait: ProgressState["waiting"][number]) => {
  if (wait.detail && wait.blockingClass === "external-blocked") {
    return textFormat.headline({ tone: "info", text: wait.detail });
  }
  return textFormat.headline({
    tone: "warn",
    text:
      wait.blockingClass === "resource-conflict" && wait.detail
        ? "Waiting for the workspace"
        : systemWaitStatus(wait.blockingClass),
    aside: factParts([wait.detail || undefined]),
  });
};

const failureKey = (unit: ProgressUnitState) => {
  const failure = unit.failure;
  if (failure === undefined) return undefined;
  const detail = unit.label.startsWith("@")
    ? failure.detail.replaceAll(unit.label, "<extension>")
    : failure.detail;
  return JSON.stringify([unit.status, failure.category, detail]);
};

const workCounts = (state: ProgressState) => {
  const group = phaseItems(state);
  const running = activeLeaves(state).length;
  const finished = group.filter((item) => item.status !== "running").length;
  const total = group[0]?.total;
  const problems = group.filter(incomplete).length;
  const coherent =
    total !== undefined &&
    Number.isSafeInteger(total) &&
    total > 0 &&
    group.every(
      (item) =>
        item.total === total &&
        Number.isSafeInteger(item.index) &&
        item.index >= 0 &&
        item.index < total,
    ) &&
    new Set(group.map((item) => item.index)).size === group.length;
  return [
    running > 1 ? `${String(running)} running` : undefined,
    coherent && finished > 0 ? `${String(finished)} of ${String(total)} finished` : undefined,
    problems > 0 ? `${String(problems)} unsuccessful` : undefined,
  ];
};

const activityName = (state: ProgressState, presentation?: OperationPresentation) =>
  state.phase === "apply" && presentation
    ? `${presentation.verb.gerund} ${presentation.subject.plural}`
    : state.phase === undefined || state.phase === "apply"
      ? (state.operation?.name ?? "")
      : state.phase === "planning" && state.operation?.mode === "preview"
        ? "Preparing a preview"
        : capitalized(phaseLabel(state.phase, presentation));

/** The last cell stays free so a full meter cannot trigger automatic wrap. */
export const liveActivity = (
  state: ProgressState,
  presentation: OperationPresentation | undefined,
  change: ActivitySample["change"],
  width: number,
  style: PaintStyle & { readonly glyphs: Glyphs },
  frame: number,
): string => {
  const unit = activeUnit(state);
  const measure = unit?.measure;
  const ascii = style.glyphs === asciiGlyphs;
  const spinner = ascii ? "|/-\\" : "⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏";
  const available = width - 1;
  const safe = (value: string) => value.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ");
  const clip = (value: string, cells: number) =>
    truncateLine(safe(value), cells, ascii ? "..." : "…");
  const ink = (value: string) => paintValue(value, resolveStyle(style), "info");
  const name = unit?.label;
  const task = (room: number) => {
    const activity = activityName(state, presentation);
    if (!name) return activity;
    if (state.phase === "apply") return (presentation?.verb.gerund ?? "Working on") + " " + name;
    if (state.phase !== "resolution" && state.phase !== "acquisition") return activity;
    const detail =
      state.phase === "acquisition"
        ? "Fetching " + name
        : activity + style.glyphs.keySeparator + name;
    return displayWidth(detail) <= room ? detail : name;
  };
  if (!measure || (unit?.attempt && unit.attempt.n > 1 && measure.done === 0)) {
    const facts = workCounts(state)
      .filter((part) => part !== undefined)
      .map(plain)
      .join(style.glyphs.separator);
    const title = task(available - 3);
    const label =
      facts && displayWidth(title + facts) + 5 <= available
        ? title + "  " + facts
        : !name && facts
          ? facts
          : title;
    return ink(spinner.charAt(frame % spinner.length)) + "  " + clip(label, available - 3);
  }
  const amount = progressMeasure(measure);
  const room = available - displayWidth(amount) - 2;
  const label =
    change === "unchanged" ? "Still at" : change === "resumed" ? "Moving again" : task(room);
  const extra = change === "observed" || !name ? "" : "  " + safe(name);
  if (room < 4) return clip(amount, available);
  const title = clip(label, room);
  const spare = room - displayWidth(title);
  const total = measure.total;
  if (
    change === "observed" &&
    total !== undefined &&
    total > 0 &&
    measure.done >= 0 &&
    measure.done <= total &&
    spare >= 10
  ) {
    const size = Math.min(16, spare - 2);
    const fill = Math.floor((size * measure.done) / total);
    return (
      title +
      "  " +
      ink((ascii ? "#" : "━").repeat(fill)) +
      (ascii ? "-" : "─").repeat(size - fill) +
      "  " +
      amount
    );
  }
  return title + "  " + amount + (displayWidth(extra) <= spare ? extra : "");
};

export const progressActivity = (
  state: ProgressState,
  elapsedMs: number,
  presentation?: OperationPresentation,
  change: ActivitySample["change"] = "observed",
): Lines => {
  if (state.settled !== undefined || state.operation === undefined) return [];
  const wait = state.waiting.at(-1);
  if (wait !== undefined) return wait.blockingClass === "human-required" ? [] : [waitLine(wait)];
  const unit = activeUnit(state);
  const name = unit === undefined ? undefined : extensionName(unit.label, "auto");
  const retry = unit?.attempt === undefined ? undefined : retryAttempt(unit.attempt);
  const measure =
    unit?.measure === undefined || (retry && unit.measure.done === 0)
      ? undefined
      : progressMeasure(unit.measure);
  const activity = activityName(state, presentation);
  const info = (text: Text, ...facts: ReadonlyArray<Text | undefined>) => [
    textFormat.headline({ tone: "info", text, aside: factParts(facts) }),
  ];
  if (change === "reminder") return info(activity, `${duration(elapsedMs)} elapsed`);
  if (name !== undefined) {
    if (measure && change === "unchanged") return info(`Still at ${measure}`, name);
    if (measure && change === "resumed")
      return info(
        "Moving again",
        measure,
        state.units.filter((item) => item.phase === state.phase).length > 1 ? name : undefined,
      );
    if (!measure && retry) return info(name, retry);
    if (state.phase === "acquisition") return info([{ text: "Fetching " }, ...name], measure);
    if (measure) return info(name, measure);
    if (state.phase === "apply")
      return info(
        [{ text: (presentation?.verb.gerund ?? "Working on") + " " }, ...name],
        ...workCounts(state),
      );
  }
  return info(activity, ...workCounts(state), state.phase === "planning" ? undefined : name);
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
      // A reasonless acquisition stop is explained by the operation result.
      if (
        unit.failure === undefined &&
        !options.detailed &&
        (unit.status === "failed" ||
          (unit.phase === "acquisition" &&
            (unit.status === "cancelled" || unit.status === "interrupted")))
      )
        continue;
      if (incomplete(unit)) {
        const tone: Tone = unit.status === "failed" ? "error" : "warn";
        const reason =
          previousLabel !== undefined && !options.detailed
            ? [{ text: "Same issue as " }, ...extensionName(previousLabel, "auto")]
            : unit.failure?.detail;
        doc.push(
          textFormat.callout({
            tone,
            title: [...extensionName(unit.label, "auto"), { text: ` ${unitState(unit.status)}` }],
            children: reason === undefined ? [] : [textFormat.paragraph({ text: reason })],
          }),
        );
      }
    }
    const retry = unit.attempt === undefined ? undefined : retryAttempt(unit.attempt);
    if (!options.quiet && retry !== undefined && unit.attempt?.n !== prior?.attempt?.n) {
      doc.push(
        textFormat.headline({
          tone: "info",
          text: extensionName(unit.label, "auto"),
          aside: factParts([retry]),
        }),
      );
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
      doc.push(waitLine(wait));
    }
  }
  // The typed feature result owns the operation verdict. A successful Effect
  // can carry a failed or indeterminate product assessment, so do not infer it.
  return doc;
};
