import * as textFormat from "../../screen/paint-text.js";
import { recoverySwitch, type FailureSuggestedAction } from "@agentxm/workspace-kernel/operations";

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
  operationResultDoc,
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
  const said = [...finding.details, ...finding.helps];
  const [first, ...rest] = said;
  return [
    childLine(finding.ruleId, first),
    ...(detailed ? rest.map((line) => childLine(cellText(line), undefined)) : []),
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
  cells: [cellText(finding.title), finding.path, [{ text: "fixed", tone: "ok" }]],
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

const fixSuggestion = (fixable: number): FailureSuggestedAction => ({
  description: `Apply ${fixable === 1 ? "the available automatic fix" : `${String(fixable)} available automatic fixes`}`,
  invocation: { command: ["lint"], arguments: [recoverySwitch("--fix", true)] },
});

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
      ...(remaining.length === 0 ? [] : [{ text: "; " }, ...remaining, { text: " remain" }]),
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
          title: "The registry will still block publish on these rules",
          children: ruleIds.map((id) => textFormat.paragraph({ tone: "dim", text: id })),
        }),
      ];

/**
 * `axm lint` as a ledger: one row per finding — what is wrong, where, and
 * whether `--fix` repairs it — with the rule and what it says on a dim line
 * beneath, errors first. A rule that repeats folds into one row with a
 * location count. `--fix` puts what it fixed in the same ledger as ordinary
 * fixed rows, above what remains. The verdict carries the counts, how many
 * are fixable, and the exit code when the run fails.
 */
export const lintDoc = (input: LintViewInput): Lines => {
  const { detailed, quiet } = ledgerViewPolicy(input.verbosity);
  // Quiet keeps what a person must act on: the errors, with where they are.
  const shown = quiet
    ? input.findings.filter((finding) => finding.severity === "error")
    : input.findings;
  const remaining = findingRows(shown, detailed);
  const rows = [...(quiet ? [] : input.repaired.map(fixedRow)), ...remaining.rows];
  const fixable = input.findings.filter((finding) => finding.fixable).length;
  const where = {
    scope: input.scope,
    ...(input.project === undefined ? {} : { project: input.project }),
  };

  const conditions: ReadonlyArray<FormatLine> = quiet
    ? []
    : [
        ...(input.normalization === undefined
          ? []
          : [
              conditionDoc({
                tone: "info",
                title: `Would normalize ${count(input.normalization.length, "instruction alias", "instruction aliases")}`,
                children: [
                  textFormat.fields({
                    fields: input.normalization.map((change) => ({
                      label: change.change,
                      value: change.path,
                    })),
                  }),
                ],
              }),
            ]),
        ...driftCallout(input.driftBanner),
      ];

  if (rows.length === 0) {
    return operationResultDoc({
      body: [],
      conditions,
      verdict: [
        textFormat.headline({
          tone: "ok",
          text: input.driftBanner.length === 0 ? "No findings" : "No other findings",
          aside: factParts([scopePhrase(where.scope, where.project)]),
        }),
      ],
    });
  }

  const aside = factParts([
    remaining.folded ? `in ${count(uniquePaths(shown).length, "location")}` : undefined,
    fixable === 0 || input.fix ? undefined : `${String(fixable)} fixable`,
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

  return operationResultDoc({
    title: quiet ? [] : titleDoc(input.fix ? "Fix" : "Lint", where),
    body: [
      textFormat.ledger({ columns, rows }),
      ...(remaining.folded && !quiet
        ? [textFormat.paragraph({ tone: "dim", text: FOLD_HINT })]
        : []),
    ],
    conditions,
    verdict: [verdict],
    ...(fixable === 0 || input.fix || quiet ? {} : { next: [fixSuggestion(fixable)] }),
  });
};
