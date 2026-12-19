import * as textFormat from "../../screen/paint-text.js";
import type { KnowledgeRuleSet } from "@agentxm/extension-content/knowledge";
import type { KnowledgeLintQueryResultSchema } from "@agentxm/workspace-features/knowledge-query";

import { ExitCode } from "../../app-error/index.js";
import {
  count,
  emptyDoc,
  exitPhrase,
  list,
  operationResultDoc,
  titleDoc,
  type Lines,
} from "../../screen/index.js";

const ruleSetLabels = {
  "okf-conformance": "OKF conformance",
  "agentxm-profile": "AgentXM profile",
  "registry-safety": "Registry safety",
} as const satisfies Record<KnowledgeRuleSet, string>;

/** Keep the location copyable and the rule profile attached to its diagnostic. */
export const knowledgeLintDoc = (
  document: typeof KnowledgeLintQueryResultSchema.Type,
  result: { readonly bundleCount: number; readonly errorCount: number },
): Lines => {
  const bundles = count(result.bundleCount, "bundle");
  if (document.diagnostics.length === 0) {
    return emptyDoc({ tone: "ok", statement: "No findings", facts: [`in ${bundles}`] });
  }
  const warnings = document.diagnostics.filter(
    (diagnostic) => diagnostic.severity !== "error",
  ).length;
  const findings = document.diagnostics.map((diagnostic) => {
    const line =
      diagnostic.line === undefined
        ? ""
        : `:${String(diagnostic.line)}${diagnostic.column === undefined ? "" : `:${String(diagnostic.column)}`}`;
    const error = diagnostic.severity === "error";
    return textFormat.paragraph({
      text: [
        { text: `${diagnostic.bundle}/${diagnostic.relativePath}${line}`, kind: "identifier" },
        { text: error ? "  error  " : "  warning  ", tone: error ? "error" : "warn" },
        { text: diagnostic.message },
        { text: ` (${ruleSetLabels[diagnostic.ruleSet]})`, tone: "dim" },
      ],
    });
  });
  return operationResultDoc({
    title: titleDoc("Lint knowledge", { facts: [bundles] }),
    body: [textFormat.entries(findings.map((finding) => [finding])), textFormat.blank],
    verdict: [
      textFormat.headline({
        verdict: true,
        tone: result.errorCount > 0 ? "error" : "warn",
        text: list([
          ...(result.errorCount === 0 ? [] : [count(result.errorCount, "error")]),
          ...(warnings === 0 ? [] : [count(warnings, "warning")]),
        ]),
        ...(result.errorCount > 0 ? { aside: [{ text: exitPhrase(ExitCode.Issues) }] } : {}),
      }),
    ],
  });
};
