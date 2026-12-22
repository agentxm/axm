import { recoverySwitch, type FailureSuggestedAction } from "@agentxm/workspace-kernel/operations";
import { inventoryCounts } from "../inventory-view.js";
import { agentDisplayName } from "../../operation-view.js";
import * as textFormat from "../../screen/paint-text.js";
import type { LocalCheckDocument } from "@agentxm/workspace-features/inspection";
import {
  conditionDoc,
  list,
  NO_CHANGES_MADE,
  suggestionsDoc,
  factParts,
  tableDoc,
  type FormatLine,
  type Lines,
} from "../../screen/index.js";

/** One condition naming every line it covers, or nothing where there are none. */
const groupedCondition = (
  tone: "warn" | "error" | "info",
  title: string,
  lines: ReadonlyArray<string>,
): ReadonlyArray<FormatLine> =>
  lines.length === 0 ? [] : [conditionDoc({ tone, title, body: lines })];

const checkName = (kind: LocalCheckDocument["checks"][number], detailed: boolean): string =>
  kind === "convergence" ? (detailed ? "workspace sync (convergence)" : "workspace sync") : kind;

const coverageGaps = (result: LocalCheckDocument, detailed: boolean): ReadonlyArray<string> => {
  const gaps = new Map<string, Array<string>>();
  for (const assessment of result.assessments) {
    if (assessment.coverage.state !== "incomplete") continue;
    for (const reason of assessment.coverage.reasons) {
      const checks = gaps.get(reason) ?? [];
      const name = checkName(assessment.kind, detailed);
      if (!checks.includes(name)) checks.push(name);
      gaps.set(reason, checks);
    }
  }
  return [...gaps].map(([reason, checks]) => `${checks.join(", ")}: ${reason}`);
};

const unresolvedSelections = (result: LocalCheckDocument): ReadonlyArray<string> =>
  result.selection.requests
    .filter((request) => request.resolution !== "resolved")
    .map((request) => `${request.input}: ${request.reason ?? request.resolution}`);

const compatibilityIssues = (result: LocalCheckDocument): ReadonlyArray<string> => [
  ...result.compatibility.flatMap((entry) => [
    ...(entry.constraint.status === "conflict"
      ? [
          `${entry.type}:${entry.name} has conflicting version requirements (${entry.constraint.contributors.map((contributor) => `${contributor.range} at ${contributor.location}`).join("; ")})`,
        ]
      : []),
    // Other package problems are already explained under Incomplete checks.
    ...(entry.observation?.status === "constraint-mismatch"
      ? [`${entry.type}:${entry.name} doesn't match the required version range`]
      : entry.observation?.status === "wrong-origin"
        ? [`${entry.type}:${entry.name} doesn't match the configured extension or source`]
        : []),
  ]),
  ...(result.checks.includes("compatibility")
    ? result.inspection.items.flatMap((item) =>
        item.agentOutputStatuses
          .filter((outcome) => outcome.outcome === "unsupported")
          .map(
            (outcome) =>
              `${item.identity.name} on ${agentDisplayName(outcome.agentId)}: ${outcome.reason}`,
          ),
      )
    : []),
  ...(result.officialSkillCompatibility !== undefined &&
  result.officialSkillCompatibility.status !== "compatible"
    ? [
        `Official AXM skill: ${result.officialSkillCompatibility.detail ?? result.officialSkillCompatibility.reasonCode ?? "incompatible"}`,
      ]
    : []),
];

export const localCheckActions = (
  result: LocalCheckDocument,
): ReadonlyArray<FailureSuggestedAction> =>
  result.reconciliation.length === 0
    ? []
    : [
        {
          description: "Review the proposed workspace changes",
          invocation: { command: ["sync"], arguments: [recoverySwitch("--preview", true)] },
        },
      ];

/** State the outcome and any proposed repair before the evidence behind it. */
export const localCheckDoc = (
  result: LocalCheckDocument,
  detailed = false,
  next = localCheckActions(result),
): Lines => {
  const assessed = result.assessments.filter((row) => row.coverage.state !== "not-requested");
  const allSatisfied =
    assessed.length > 0 && assessed.every((row) => row.conclusion === "satisfied");
  const inline = new Set(
    result.inspection.items.flatMap(({ identity }) =>
      identity.source.authority === "inline" ? [identity.name] : [],
    ),
  );
  const subjects = inventoryCounts(result.scope.subjects, inline);
  const checked = assessed.length > 0 && assessed.every((row) => row.coverage.state === "complete");
  const compact = !detailed && result.verdict.ok && allSatisfied;
  return [
    textFormat.headline({
      tone: result.verdict.ok ? "ok" : "warn",
      text: result.verdict.ok
        ? compact
          ? `Passed ${list(assessed.map((row) => checkName(row.kind, detailed)))}`
          : allSatisfied
            ? "All selected checks passed"
            : "No issues requiring action"
        : "Selected checks need attention",
      aside: factParts([`${list(subjects)} ${checked ? "checked" : "in scope"}`, NO_CHANGES_MADE]),
    }),
    ...groupedCondition(
      "info",
      "Proposed sync changes",
      result.reconciliation.map((step) => `${step.label}: ${step.message ?? step.readiness}`),
    ),
    ...result.findings.map((finding) =>
      conditionDoc({
        tone:
          finding.severity === "error" ? "error" : finding.severity === "warning" ? "warn" : "info",
        title: finding.message,
        facts: [finding.ruleId],
      }),
    ),
    ...groupedCondition("warn", "Couldn't identify some selections", unresolvedSelections(result)),
    ...groupedCondition("warn", "Compatibility needs attention", compatibilityIssues(result)),
    ...groupedCondition("warn", "Incomplete checks", coverageGaps(result, detailed)),
    ...(detailed
      ? tableDoc(result.scope.subjects, [
          {
            header: "Item",
            role: "name",
            value: (row) =>
              row.type === "mcp-server" ? `mcps/${row.name}` : `${row.type}:${row.name}`,
          },
          {
            header: "Included because",
            priority: "required",
            value: (row) =>
              row.requested
                ? "requested"
                : row.includedBy
                    .map((reason) => `${reason.kind.replaceAll("-", " ")}: ${reason.source}`)
                    .join("; "),
          },
        ])
      : []),
    ...(compact
      ? []
      : tableDoc(detailed ? result.assessments : assessed, [
          { header: "Check", role: "name", value: (row) => checkName(row.kind, detailed) },
          {
            header: "Coverage",
            priority: "required",
            value: (row) => row.coverage.state.replaceAll("-", " "),
          },
          {
            header: "Result",
            priority: "required",
            value: (row) =>
              row.conclusion === "satisfied" ? "passed" : row.conclusion.replaceAll("-", " "),
          },
        ])),
    ...suggestionsDoc(next),
  ];
};
