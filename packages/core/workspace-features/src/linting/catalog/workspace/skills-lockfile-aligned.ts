/** Reports alignment between desired external Skills and accepted resolutions. */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import {
  acceptedRowReachability,
  lockfileDisplayPath,
} from "@agentxm/workspace-kernel/workspace-state";
import { canonicalObservationFactText } from "@agentxm/workspace-kernel/projection";
import type { WorkspaceRuleContext } from "../../workspace-context.js";
import type { AdvisoryFinding, AdvisoryRule } from "@agentxm/extension-content/lint";
import { observationsReportedBy } from "./canonical-observation-findings.js";

const RULE_ID = "workspace/skills-lockfile-aligned";

const finding = (message: string, path: string): AdvisoryFinding => ({
  kind: "advisory",
  ruleId: RULE_ID,
  severity: "error",
  message,
  location: { file: path },
});

export const skillsLockfileAlignedRule: AdvisoryRule<WorkspaceRuleContext> = {
  id: RULE_ID,
  description: "Desired external Skills and accepted resolutions stay aligned.",
  kind: "advisory",
  severity: "error",
  check: (context) =>
    Effect.gen(function* () {
      if (context.health === undefined) return [];
      const graph = yield* Effect.result(context.health.desiredState);
      const lockfile = yield* Effect.result(context.workspace.state.lockfile);
      if (
        Result.isFailure(graph) ||
        Result.isFailure(lockfile) ||
        Option.isNone(lockfile.success)
      ) {
        return [];
      }
      const lockfilePath = lockfileDisplayPath(context.subject.scope);
      const unresolved = (yield* observationsReportedBy(context, RULE_ID)).map(
        ({ desired, observation }) =>
          finding(`${canonicalObservationFactText(desired, observation)}.`, lockfilePath),
      );
      // A row no desired Skill reaches is retirement's to remove; the same
      // query decides it here, so lint never reports what sync keeps. A row an
      // unresolved Pack could still route is unknown, and the root blocker
      // diagnostic already reports it.
      const undesired = Object.entries(lockfile.success.value.skills)
        .filter(
          ([name, entry]) =>
            acceptedRowReachability(graph.success, { type: "skill", key: name, entry }).decision ===
            "not-reached",
        )
        .map(([name]) =>
          finding(
            `The current configuration no longer uses the lockfile entry for skill '${name}'.`,
            lockfilePath,
          ),
        );
      return [...unresolved, ...undesired];
    }),
};
