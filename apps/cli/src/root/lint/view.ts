import * as textFormat from "../../screen/paint-text.js";
import {
  recoverySwitch,
  publicRecoveryValue,
  recoveryOption,
  recoveryPositional,
  type FailureSuggestedAction,
} from "@agentxm/workspace-kernel/operations";

import { NO_SCOPED_ROUTES, suggestionsForScope } from "../shared/scoped-command.js";
import { restoreBundledAxmSkill } from "@agentxm/workspace-kernel/resolution";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import type { FindingCounts } from "@agentxm/workspace-features/linting";
import type { LintHumanFinding } from "./human-findings.js";

import type { VerbosityLevel } from "../../cli-flags/index.js";
import {
  type Lines,
  type FormatLine,
  type LedgerColumn,
  type LedgerRow,
  type Mark,
  type Span,
  type Text,
  type Tone,
  conditionDoc,
  count,
  exitPhrase,
  factParts,
  ledgerViewPolicy,
  suggestionsDoc,
  scopePhrase,
  titleDoc,
} from "../../screen/index.js";

/**
 * A rule reported at this many locations folds into one row with a location
 * count; `--verbose` lists every location instead.
 */
const FOLD_THRESHOLD = 3;

/** How many of a folded rule's locations its child line names before counting the rest. */
const FOLD_PREVIEW = 2;

const FOLD_HINT = "--verbose lists every location";

export interface LintViewInput {
  readonly directory?: string | undefined;
  readonly recoverBundledSkill?: boolean;
  /** What remains after the run, errors first. */
  readonly findings: ReadonlyArray<LintHumanFinding>;
  /** What `--fix` repaired. */
  readonly repaired: ReadonlyArray<LintHumanFinding>;
  readonly normalization?:
    ReadonlyArray<{ readonly path: string; readonly change: string }> | undefined;
  readonly counts: FindingCounts;
  /** Rules the registry still blocks publish on although local configuration weakens them. */
  readonly driftBanner: ReadonlyArray<string>;
  readonly fix: boolean;
  readonly scope: WorkspaceScope;
  readonly staged?: boolean;
  readonly workspace?: string | undefined;
  /** The project directory's name, which the title line says lint looked in. */
  readonly project?: string | undefined;
  readonly exitCode: number;
  readonly verbosity: VerbosityLevel;
}

const columns: ReadonlyArray<LedgerColumn> = [
  { header: "Finding", role: "name" },
  { header: "Location", role: "elastic", priority: "required" },
  { header: "Fix", role: "fixed", priority: "preferred" },
];

const severityMark = (severity: LintHumanFinding["severity"]): Mark => {
  switch (severity) {
    case "error":
      return "error";
    case "warning":
      return "warn";
    case "info":
      return "info";
  }
};

/** A finding's title reads as a ledger cell, not a sentence. */
const cellText = (sentence: string): string => sentence.replace(/\.$/, "");

const fixCell = (fixable: boolean): Text => (fixable ? [{ text: "fixable", tone: "ok" }] : "");

const childLine = (lead: string, rest: string | undefined): FormatLine =>
  textFormat.paragraph({
    tone: "dim",
    text: rest === undefined ? lead : `${cellText(rest)} (${lead})`,
  });

/** The rule and the first thing it says beyond the title; verbose adds the rest. */
const findingChildren = (finding: LintHumanFinding, detailed: boolean): Lines => {
  const said = detailed
    ? [...finding.details, ...finding.helps]
    : [...finding.details.slice(0, 1), ...finding.helps.slice(0, 1)];
  const [first, ...rest] = said;
  return [
    childLine(finding.ruleId, first),
    ...rest.map((line) => childLine(cellText(line), undefined)),
  ];
};

const findingRow = (finding: LintHumanFinding, detailed: boolean): LedgerRow => ({
  mark: severityMark(finding.severity),
  cells: [cellText(finding.title), finding.path, fixCell(finding.fixable)],
  children: findingChildren(finding, detailed),
});

const uniquePaths = (findings: ReadonlyArray<LintHumanFinding>): ReadonlyArray<string> => [
  ...new Set(findings.map((finding) => finding.path)),
];

const previewPaths = (paths: ReadonlyArray<string>): string => {
  const shown = paths.slice(0, FOLD_PREVIEW);
  const more = paths.length - shown.length;
  return more === 0 ? shown.join(", ") : `${shown.join(", ")}, and ${String(more)} more`;
};

/**
 * One row for a rule that repeats: its shared title, or the invariant the rule
 * holds when the findings say different things, and how many places it holds
 * at, with the first few named beneath.
 */
const foldedRow = (findings: ReadonlyArray<LintHumanFinding>): LedgerRow | undefined => {
  const [first] = findings;
  if (first === undefined) return undefined;
  const titles = new Set(findings.map((finding) => finding.title));
  const paths = uniquePaths(findings);
  return {
    mark: severityMark(first.severity),
    cells: [
      cellText(titles.size === 1 ? first.title : first.ruleDescription),
      paths.length === 1 ? first.path : count(paths.length, "location"),
      fixCell(findings.some((finding) => finding.fixable)),
    ],
    children: [childLine(first.ruleId, paths.length === 1 ? undefined : previewPaths(paths))],
  };
};

const fixedRow = (finding: LintHumanFinding): LedgerRow => ({
  mark: "update",
  cells: [
    finding.ruleId === "workspace/instructions-target-stale"
      ? "Removed stale instruction alias"
      : "Restored instruction alias",
    finding.path,
    [{ text: "fixed", tone: "ok" }],
  ],
  children: [childLine(finding.ruleId, undefined)],
});

/** Findings grouped by rule, in the order each rule first appears. */
const byRule = (
  findings: ReadonlyArray<LintHumanFinding>,
): ReadonlyArray<ReadonlyArray<LintHumanFinding>> => {
  const groups = new Map<string, Array<LintHumanFinding>>();
  for (const finding of findings) {
    const group = groups.get(finding.ruleId);
    if (group === undefined) groups.set(finding.ruleId, [finding]);
    else group.push(finding);
  }
  return [...groups.values()];
};

const findingRows = (
  findings: ReadonlyArray<LintHumanFinding>,
  detailed: boolean,
): { readonly rows: ReadonlyArray<LedgerRow>; readonly folded: boolean } => {
  if (detailed)
    return { rows: findings.map((finding) => findingRow(finding, true)), folded: false };
  const groups = byRule(findings);
  return {
    rows: groups.flatMap((group) => {
      if (group.length < FOLD_THRESHOLD) return group.map((finding) => findingRow(finding, false));
      const row = foldedRow(group);
      return row === undefined ? [] : [row];
    }),
    folded: groups.some((group) => group.length >= FOLD_THRESHOLD),
  };
};

const severityCounts = (
  counts: FindingCounts,
  options?: { readonly withInfos: boolean },
): ReadonlyArray<Span> => {
  const present = (
    [
      { value: counts.errors, noun: "error", tone: "error" },
      { value: counts.warnings, noun: "warning", tone: "warn" },
      { value: options?.withInfos === false ? 0 : counts.infos, noun: "info", tone: "info" },
    ] as const
  ).filter((part) => part.value > 0);
  return present.flatMap((part, index) => [
    ...(index === 0
      ? []
      : [
          {
            text: index === present.length - 1 ? (present.length === 2 ? " and " : ", and ") : ", ",
          },
        ]),
    { text: count(part.value, part.noun), tone: part.tone, bold: true },
  ]);
};

const verdictTone = (counts: FindingCounts): Tone =>
  counts.errors > 0 ? "error" : counts.warnings > 0 ? "warn" : counts.infos > 0 ? "info" : "ok";

const exitPart = (exitCode: number): string | undefined =>
  exitCode === 0 ? undefined : exitPhrase(exitCode);

const fixSuggestion = (
  input: LintViewInput,
  repairable: ReadonlyArray<LintHumanFinding>,
): FailureSuggestedAction => {
  const [first] = repairable;
  return {
    description:
      first !== undefined && repairable.length === 1
        ? `${first.ruleId === "workspace/instructions-target-stale" ? "Remove the stale instruction alias" : "Restore the instruction alias"} at ${first.path}`
        : `Normalize ${count(repairable.length, "instruction alias", "instruction aliases")}`,
    invocation: {
      command: ["lint"],
      arguments: [
        recoverySwitch("--fix", true),
        ...(input.scope === "user"
          ? [recoveryOption("--scope", publicRecoveryValue(input.scope))]
          : []),
        ...(input.workspace === undefined
          ? []
          : [recoveryPositional(publicRecoveryValue(input.workspace))]),
      ],
    },
  };
};

/**
 * What `--fix` settled: how many it fixed, and the errors and warnings that
 * still need a person. Informational findings ask nothing of anyone, so they
 * stay in the ledger and out of the claim.
 */
const fixVerdict = (input: LintViewInput): FormatLine => {
  const remaining = severityCounts(input.counts, { withInfos: false });
  const fixed =
    input.repaired.length === 0
      ? "Nothing was fixable"
      : `Fixed ${count(input.repaired.length, "finding")}`;
  const aside = exitPart(input.exitCode);
  return textFormat.headline({
    verdict: true,
    tone: remaining.length === 0 ? "ok" : verdictTone({ ...input.counts, infos: 0 }),
    text: [
      { text: fixed, bold: true },
      ...(remaining.length === 0
        ? []
        : [
            { text: ". " },
            ...remaining,
            { text: input.counts.errors + input.counts.warnings === 1 ? " remains" : " remain" },
          ]),
    ],
    ...(aside === undefined ? {} : { aside: factParts([aside]) }),
  });
};

const driftCallout = (ruleIds: ReadonlyArray<string>): ReadonlyArray<FormatLine> =>
  ruleIds.length === 0
    ? []
    : [
        conditionDoc({
          tone: "warn",
          title: "Local settings weaken these rules. Violations still block publication.",
          children: ruleIds.map((id) => textFormat.paragraph({ tone: "dim", text: id })),
        }),
      ];

/** Report outstanding work first. The publication policy qualifies even a clean local run. */
export const lintDoc = (input: LintViewInput): Lines => {
  const { detailed, quiet } = ledgerViewPolicy(input.verbosity);
  // A strict run can fail on warnings alone. Keep those findings actionable in quiet mode.
  const showWarnings = !quiet || (input.exitCode !== 0 && input.counts.errors === 0);
  const shown = input.findings
    .filter(
      (finding) =>
        !quiet || finding.severity === "error" || (finding.severity === "warning" && showWarnings),
    )
    .map((finding) => (input.staged ? { ...finding, fixable: false } : finding));
  const remaining = findingRows(shown, detailed);
  const rows = [...remaining.rows, ...(quiet ? [] : input.repaired.map(fixedRow))];
  const repairable = shown.filter((finding) => finding.fixable);
  const suggestions = suggestionsForScope(
    [
      ...(input.recoverBundledSkill === true && !input.staged && input.workspace === undefined
        ? [restoreBundledAxmSkill(input.scope)]
        : []),
      ...(repairable.length === 0 || input.fix ? [] : [fixSuggestion(input, repairable)]),
    ],
    input.scope,
    NO_SCOPED_ROUTES,
    input.directory,
  );
  const where = {
    scope: input.scope,
    ...(input.project === undefined ? {} : { project: input.project }),
  };
  const hidden = [
    ...(showWarnings || input.counts.warnings === 0
      ? []
      : [count(input.counts.warnings, "warning")]),
    ...(!quiet || input.counts.infos === 0 ? [] : [count(input.counts.infos, "info")]),
  ];
  const drift = driftCallout(input.driftBanner);
  const preview =
    input.normalization === undefined
      ? []
      : [
          conditionDoc({
            tone: "info",
            title: `Would normalize ${count(input.normalization.length, "instruction alias", "instruction aliases")}. No changes made.`,
            children: [
              textFormat.fields({
                fields: input.normalization.map((change) => ({
                  label: change.change,
                  value: change.path,
                })),
              }),
            ],
          }),
        ];
  if (input.findings.length === 0 && input.repaired.length === 0) {
    return [
      ...preview,
      textFormat.headline({
        tone: drift.length === 0 ? "ok" : "neutral",
        text: drift.length === 0 ? "No findings" : "No findings under the current local rules",
        aside: factParts([scopePhrase(where.scope, where.project)]),
      }),
      ...drift,
    ];
  }

  const aside = factParts([
    remaining.folded ? `in ${count(uniquePaths(shown).length, "location")}` : undefined,
    repairable.length === 0 || input.fix ? undefined : `${String(repairable.length)} fixable`,
    exitPart(input.exitCode),
  ]);
  const verdict: FormatLine = input.fix
    ? fixVerdict(input)
    : textFormat.headline({
        verdict: true,
        tone: verdictTone(input.counts),
        text: severityCounts(input.counts),
        ...(aside.length === 0 ? {} : { aside }),
      });

  return [
    ...(quiet ? [] : titleDoc(input.fix ? "Fix" : "Lint", where)),
    ...preview,
    ...(rows.length === 0 ? [] : [textFormat.ledger({ columns, rows })]),
    ...(remaining.folded && !quiet ? [textFormat.paragraph({ tone: "dim", text: FOLD_HINT })] : []),
    verdict,
    ...(hidden.length === 0
      ? []
      : [
          textFormat.paragraph({
            tone: "dim",
            text: `${hidden.join(" and ")} hidden. Omit --quiet to see all findings.`,
          }),
        ]),
    ...(quiet ? [] : suggestionsDoc(suggestions)),
    ...drift,
  ];
};
