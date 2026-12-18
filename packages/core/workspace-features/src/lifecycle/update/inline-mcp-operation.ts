import * as Effect from "effect/Effect";
import {
  type InstallStepRequirements,
  toTypedLabel,
} from "@agentxm/workspace-kernel/reconciliation";
import * as Option from "effect/Option";
import { SETTINGS_FILENAME } from "@agentxm/extension-model/unstable/workspace-files";

import type { JobStepResult, Plan } from "@agentxm/workspace-kernel/operations";

/**
 * Why update leaves a server alone, in words a reader recognizes: its
 * connection is written in the settings file rather than taken from a
 * package, so there is no newer release to move to.
 */
const INLINE_MCP_UPDATE_REASON = `Set up directly in ${SETTINGS_FILENAME}, so there is no package to update`;

export const inlineMcpNotApplicablePlan = (name: string): Plan<InstallStepRequirements> => {
  const message = INLINE_MCP_UPDATE_REASON;
  return {
    _tag: "Plan",
    name: "Skip inline MCP server update",
    description: Option.none(),
    jobs: [
      {
        concurrency: 1,
        steps: [
          {
            key: `not-applicable:mcp-server:${name}`,
            subjects: [{ type: "mcp-server", name, unavailable: "not-applicable" }],
            readiness: "ready",
            proposal: "not-applicable",
            message,
            label: toTypedLabel("mcp-server", name),
            run: Effect.succeed({
              result: "success",
              disposition: "skipped",
              message,
            } satisfies JobStepResult),
          },
        ],
      },
    ],
  };
};
