import * as textFormat from "./paint-text.js";
import type { FailureSuggestedAction } from "@agentxm/workspace-kernel/operations";

import type { FormatLine, Lines, Field, Text, Tone } from "./doc.js";
import { factParts } from "./docs.js";
import { scopePhrase } from "./phrases.js";
import { emphatic, normalizeSuggestions } from "./presenter-helpers.js";

/**
 * The shapes a command's human result takes. Each one fixes which parts a
 * result has and the order they come in, so the order and spacing rules of
 * docs/architecture/commands/terminal-design.md hold by construction: the
 * verdict can lead a long result and any follow-up comes last. A view chooses the shape its result means and fills it; it never
 * arranges the nodes itself.
 */

/** Where a command acts, stated once under its title so no row repeats it. */
export interface TitleWhere {
  readonly scope?: "project" | "user";
  /** The project directory's name, so a reader with several checkouts sees which one changed. */
  readonly project?: string;
  readonly agents?: ReadonlyArray<string>;
  /** Other facts about where the command acts, such as the account it publishes as. */
  readonly facts?: ReadonlyArray<Text | undefined>;
}

/** The title that opens a result with a ledger: what it is doing, then where. */
export const titleDoc = (title: string, where: TitleWhere = {}): Lines => {
  const aside = factParts([
    where.scope === undefined ? undefined : scopePhrase(where.scope, where.project),
    where.agents === undefined || where.agents.length === 0
      ? undefined
      : `agents: ${where.agents.join(", ")}`,
    ...(where.facts ?? []),
  ]);
  return [
    textFormat.headline({
      tone: "neutral",
      text: emphatic(title),
      ...(aside.length === 0 ? {} : { aside }),
    }),
    textFormat.blank,
  ];
};

/** The actions `Next` offers; an invocation is rendered as the command a person runs. */
type NextActions = ReadonlyArray<FailureSuggestedAction>;

const nextDoc = (next: NextActions | undefined): Lines => {
  const actions = normalizeSuggestions(next);
  return actions.length === 0 ? [] : [textFormat.next({ actions })];
};

/**
 * A command that reviewed or changed several units: its title, the
 * ledger and whatever the ledger carries, the conditions it reports about
 * those units, its verdict, and `Next`.
 */
export interface OperationResultView {
  /** Absent where there is no ledger, or quiet leaves the narration out. */
  readonly title?: Lines;
  readonly body: Lines;
  /** Conditions about the units, always callouts, between the rows and the verdict. */
  readonly conditions?: ReadonlyArray<FormatLine>;
  readonly verdict: Lines;
  readonly verdictFirst?: boolean;
  /** What follows the verdict before `Next`, such as the links a publish produced. */
  readonly after?: Lines;
  readonly next?: NextActions;
}

export const operationResultDoc = (result: OperationResultView): Lines => [
  ...(result.title ?? []),
  ...(result.verdictFirst ? result.verdict : []),
  ...result.body,
  ...(result.conditions ?? []),
  ...(result.verdictFirst ? [] : result.verdict),
  ...(result.after ?? []),
  ...nextDoc(result.next),
];

/**
 * A command that found nothing to show or nothing to do: one statement, with
 * no closing stop, and where it says so the command that would change that.
 * A no-op outcome is `ok` and keeps its glyph; an empty read is `neutral`.
 */
export interface EmptyResult {
  readonly tone?: Extract<Tone, "ok" | "neutral" | "info">;
  readonly statement: string;
  /** Facts beneath the statement, such as where the command looked. */
  readonly facts?: ReadonlyArray<Text | undefined>;
  readonly next?: NextActions;
}

const phrase = (statement: string): string => statement.trimEnd().replace(/\.$/u, "");

export const emptyDoc = (result: EmptyResult): Lines => {
  const aside = factParts(result.facts ?? []);
  return [
    textFormat.headline({
      tone: result.tone ?? "neutral",
      text: phrase(result.statement),
      ...(aside.length === 0 ? {} : { aside }),
    }),
    ...nextDoc(result.next),
  ];
};

/**
 * A command that settled one thing and has facts to record about it: the
 * verdict and its facts, the record as fields, the conditions that deserve
 * attention, then `Next`. Deprecations, visibility changes, upgrades, and
 * cache maintenance share it.
 */
export interface RecordResult {
  readonly tone: Tone;
  readonly verdict: string;
  readonly facts?: ReadonlyArray<Text | undefined>;
  readonly fields?: ReadonlyArray<Field | undefined>;
  /** Prose that explains the record, such as a reason, beneath the fields. */
  readonly notes?: ReadonlyArray<Text>;
  readonly conditions?: ReadonlyArray<FormatLine>;
  /** Detail sections a reader asked for, such as the commands an upgrade ran. */
  readonly sections?: ReadonlyArray<{ readonly title: Text; readonly children: Lines }>;
  readonly next?: NextActions;
}

export const recordDoc = (result: RecordResult): Lines => {
  const aside = factParts(result.facts ?? []);
  const fields = (result.fields ?? []).filter((field): field is Field => field !== undefined);
  return [
    textFormat.headline({
      tone: result.tone,
      text: phrase(result.verdict),
      ...(aside.length === 0 ? {} : { aside }),
    }),
    ...(fields.length === 0 ? [] : [textFormat.fields({ fields })]),
    ...(result.notes ?? []).map((text): FormatLine => textFormat.paragraph({ text })),
    ...(result.conditions ?? []),
    ...(result.sections ?? []).map((section): FormatLine =>
      textFormat.section({
        title: section.title,
        children: section.children,
      }),
    ),
    ...nextDoc(result.next),
  ];
};

/**
 * A condition that deserves attention: its mark and title, facts at the value
 * column, and the prose or fields that explain it.
 */
export const conditionDoc = (condition: {
  readonly tone: Extract<Tone, "warn" | "error" | "info">;
  readonly title: Text;
  readonly facts?: ReadonlyArray<Text | undefined>;
  readonly body?: ReadonlyArray<Text>;
  readonly children?: Lines;
}): FormatLine => {
  const aside = factParts(condition.facts ?? []);
  const children: Lines = [
    ...(condition.body ?? []).map((text): FormatLine => textFormat.paragraph({ text })),
    ...(condition.children ?? []),
  ];
  return textFormat.callout({
    tone: condition.tone,
    title: condition.title,
    ...(aside.length === 0 ? {} : { aside }),
    ...(children.length === 0 ? {} : { children }),
  });
};
