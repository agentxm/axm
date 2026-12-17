import { recoverySwitch, type FailureSuggestedAction } from "@agentxm/workspace-kernel/operations";
import { agentDisplayName } from "../../operation-view.js";
import * as textFormat from "../../screen/paint-text.js";
import type { LocalCheckDocument } from "@agentxm/workspace-features/inspection";
import {
  conditionDoc,
  count,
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

const coverageGaps = (result: LocalCheckDocument): ReadonlyArray<string> => {
  const gaps = new Map<string, Array<string>>();
  for (const assessment of result.assessments) {
    if (assessment.coverage.state !== "incomplete") continue;
    for (const reason of assessment.coverage.reasons) {
      const checks = gaps.get(reason) ?? [];
      if (!checks.includes(assessment.kind)) checks.push(assessment.kind);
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
          `${entry.type}:${entry.name} has conflicting constraints (${entry.constraint.contributors.map((contributor) => `${contributor.range} at ${contributor.location}`).join("; ")})`,
        ]
      : []),
    ...(entry.observation !== undefined &&
    entry.observation.status !== "usable" &&
    entry.observation.status !== "not-applicable"
      ? [`${entry.type}:${entry.name} is ${entry.observation.status}`]
      : []),
  ]),
  ...(result.checks.includes("compatibility")
    ? result.inspection.items.flatMap((item) =>
        item.agentOutcomes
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
  const subjects = count(result.scope.subjects.length, "local subject");
  const compact = !detailed && result.verdict.ok && allSatisfied;
  return [
    textFormat.headline({
      tone: result.verdict.ok ? "ok" : "warn",
      text: result.verdict.ok
        ? compact
          ? `Passed ${list(assessed.map((row) => row.kind))}`
          : allSatisfied
            ? "Selected checks satisfied"
            : "No issues requiring action"
        : "Selected checks need attention",
      aside: factParts([subjects, NO_CHANGES_MADE]),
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
    ...groupedCondition("warn", "Some selections did not resolve", unresolvedSelections(result)),
    ...groupedCondition("warn", "Compatibility needs attention", compatibilityIssues(result)),
    ...groupedCondition("warn", "Incomplete checks", coverageGaps(result)),
    ...(detailed
      ? tableDoc(result.scope.subjects, [
          { header: "Subject", role: "name", value: (row) => `${row.type}:${row.name}` },
          {
            header: "Included because",
            priority: "required",
            value: (row) =>
              row.requested
                ? "requested"
                : row.includedBy.map((reason) => `${reason.kind}: ${reason.source}`).join("; "),
          },
        ])
      : []),
    ...(compact
      ? []
      : tableDoc(detailed ? result.assessments : assessed, [
          { header: "Check", role: "name", value: (row) => row.kind },
          {
            header: "Coverage",
            priority: "required",
            value: (row) => row.coverage.state.replaceAll("-", " "),
          },
          {
            header: "Conclusion",
            priority: "required",
            value: (row) => row.conclusion.replaceAll("-", " "),
          },
        ])),
    ...suggestionsDoc(next),
  ];
};
