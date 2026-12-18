import * as Effect from "effect/Effect";
import {
  type InstallStepRequirements,
  toTypedLabel,
} from "@agentxm/workspace-kernel/reconciliation";
import * as Option from "effect/Option";

import type { JobStepResult, Plan } from "@agentxm/workspace-kernel/operations";

export const inlineMcpNotApplicablePlan = (name: string): Plan<InstallStepRequirements> => {
  const message = `${name} is configured directly in the workspace. Run axm sync to apply its settings`;
  return {
    _tag: "Plan",
    name: "Skip inline MCP server update",
    description: Option.some(`${name} is authored directly in workspace configuration`),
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
