/**
 * Reports desired extensions whose canonical content is absent.
 *
 * The canonical observation is the judge: a desired node observed `missing`
 * has an accepted resolution, or is workspace-authored, and no canonical
 * content. Desired means the desired-state graph holds the node, whatever its
 * activation — sync realizes a disabled node's content as it does an enabled
 * one's — so a member of a disabled Pack, which the graph does not hold, is
 * not reported.
 */
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import { AXM_SKILL_FQN } from "@agentxm/cli-maintenance/official-skill/domain";
import { extensionTypeSentenceLabels } from "@agentxm/extension-model/unstable/extensions/common";
import { isWorkspaceSourceLocator } from "@agentxm/extension-model/unstable/sources/workspace";
import {
  type DesiredExtensionNode,
  acquiredRootDisplayPath,
  settingsDisplayPath,
} from "@agentxm/workspace-kernel/workspace-state";
import type { WorkspaceRuleContext } from "../../workspace-context.js";
import type { AdvisoryFinding, AdvisoryRule } from "@agentxm/extension-content/lint";
import { observationsReportedBy } from "./canonical-observation-findings.js";

const RULE_ID = "workspace/configured-but-not-installed";

/** Whether the node's direct declaration names a workspace source. */
const declaresWorkspaceSource = (desired: DesiredExtensionNode): boolean =>
  desired.origins.some(
    (origin) =>
      origin.type === "settings" &&
      origin.source !== undefined &&
      isWorkspaceSourceLocator(origin.source),
  );

const findingFor = (
  desired: DesiredExtensionNode,
  scope: WorkspaceRuleContext["subject"]["scope"],
): AdvisoryFinding => {
  const label = extensionTypeSentenceLabels[desired.type];
  return {
    kind: "advisory",
    ruleId: RULE_ID,
    severity: "error",
    message: declaresWorkspaceSource(desired)
      ? `${label} '${desired.name}' declares a workspace source, but its authored canonical package is missing from the configured authored root.`
      : `${label} '${desired.name}' is desired, but its canonical content is missing from ${acquiredRootDisplayPath(scope)}.`,
    location: { file: settingsDisplayPath(scope) },
  };
};

export const configuredButNotInstalledRule: AdvisoryRule<WorkspaceRuleContext> = {
  id: RULE_ID,
  description: "Configured extensions have canonical content in the scope's canonical roots.",
  kind: "advisory",
  severity: "error",
  check: (context) =>
    Effect.gen(function* () {
      const observed = yield* observationsReportedBy(context, RULE_ID);
      const findings: AdvisoryFinding[] = [];
      for (const { desired } of observed) {
        // Compatibility owns this finding when it can name the bundled recovery.
        if (
          desired.identity.authority === "bundled" &&
          desired.identity.fqn === AXM_SKILL_FQN &&
          context.officialAxmSkill !== undefined
        ) {
          const assessment = yield* Effect.result(context.officialAxmSkill);
          if (
            Result.isSuccess(assessment) &&
            assessment.success._tag === "assessed" &&
            assessment.success.compatibility.reasonCode === "axm-skill-missing"
          )
            continue;
        }
        findings.push(findingFor(desired, context.subject.scope));
      }
      return findings;
    }),
};
