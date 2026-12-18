/** Reports invalid observed state for desired Knowledge bundles. */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import type { WorkspaceRuleContext } from "../../workspace-context.js";
import type { AdvisoryFinding, AdvisoryRule } from "@agentxm/extension-content/lint";
import { canonicalObservationFactText } from "@agentxm/workspace-kernel/projection";
import { observationsReportedBy } from "./canonical-observation-findings.js";
import {
  acquiredRootDisplayPath,
  settingsDisplayPath,
} from "@agentxm/workspace-kernel/workspace-state";

const RULE_ID = "workspace/knowledge-state-valid";

export const knowledgeStateValidRule: AdvisoryRule<WorkspaceRuleContext> = {
  id: RULE_ID,
  description: "Desired Knowledge content has usable canonical state.",
  kind: "advisory",
  severity: "error",
  check: (context) =>
    Effect.gen(function* () {
      const [unmanaged, locked] = yield* Effect.all([
        Effect.result(context.workspace.knowledge.unmanaged),
        Effect.result(context.workspace.knowledge.locked),
      ]);
      const lockedNames = Result.isFailure(locked)
        ? new Set<string>()
        : new Set(Option.getOrElse(locked.success, () => []).map(({ name }) => name));
      const unmanagedFindings = Result.isFailure(unmanaged)
        ? []
        : unmanaged.success.flatMap(
            ({ key, observed: occurrence }): ReadonlyArray<AdvisoryFinding> =>
              lockedNames.has(key.name) ||
              !occurrence.contentRoot
                .replaceAll("\\", "/")
                .includes(`/${acquiredRootDisplayPath(context.subject.scope)}/`)
                ? []
                : [
                    {
                      kind: "advisory",
                      ruleId: RULE_ID,
                      severity: "error",
                      message: `Knowledge bundle '${key.name}' is present in the install directory, but AXM could not verify that it manages the bundle.`,
                      location: { file: acquiredRootDisplayPath(context.subject.scope) },
                    },
                  ],
          );
      const observed = yield* observationsReportedBy(context, RULE_ID);
      const observedFindings = observed.map(({ desired, observation }): AdvisoryFinding => ({
        kind: "advisory",
        ruleId: RULE_ID,
        severity: "error",
        message: `${canonicalObservationFactText(desired, observation)}.`,
        location: { file: observation.path ?? settingsDisplayPath(context.subject.scope) },
      }));
      return [...unmanagedFindings, ...observedFindings];
    }),
};
