import { Param, Argument, Command } from "effect/cli";
import * as Effect from "effect/Effect";
import { ConfigureAgents } from "@agentxm/workspace-features/configuration";
import { SyncWorkspace } from "@agentxm/workspace-features/sync";
import { failureToAppError, toAppError } from "../../app-error/conversions.js";
import { acceptWarningsFlag, discardModifiedFlag } from "../../cli-flags/index.js";
import { withArgvTracking } from "../../cli-runtime/index.js";
import { scopeFlag } from "../../cli-flags/scope-flag.js";
import { withManagedOutputOverrides, withRuntime, withWorkspace } from "../../runtime.js";
import { emitNoOpOutcome, emitOperationResult } from "../../operation-output.js";
import { withOperationLifecycle } from "../../operation-lifecycle.js";
import { makePublicPositionalPlanInvocation } from "../shared/confirmation-recovery.js";
import {
  previewCapabilityFlag,
  previewableCapabilities,
  withCommandCapabilities,
} from "../shared/command-capabilities.js";

export interface AgentsRemoveArgs {
  readonly ids: ReadonlyArray<string>;
  readonly force: boolean;
  readonly preview: boolean;
}

const PLAN_NAME = "Remove coding agents";

export const handleAgentsRemove = (args: AgentsRemoveArgs) =>
  withOperationLifecycle(
    { mode: args.preview ? "preview" : "apply", planName: PLAN_NAME },
    handleAgentsRemoveBody(args),
  );

const handleAgentsRemoveBody = Effect.fn("Agents.remove")(function* (args: AgentsRemoveArgs) {
  const candidate = yield* ConfigureAgents.remove
    .prepare({ ids: args.ids })
    .pipe(Effect.mapError(failureToAppError));

  if (candidate._tag === "Unchanged") {
    yield* emitNoOpOutcome({
      planName: PLAN_NAME,
      planDescription: `Remove ${args.ids.join(", ")} and clean up files managed by AXM`,
      message: candidate.message,
    });
    return;
  }

  const withdrawal = SyncWorkspace.planAgentWithdrawal({
    expectedNames: candidate.reconciliation.expectedNames,
    desiredAgentIds: candidate.reconciliation.desiredAgentIds,
    configuredAgents: candidate.configuredAgents,
  }).pipe(Effect.mapError(toAppError));

  const { execution, recovery } = yield* makePublicPositionalPlanInvocation(
    args,
    candidate.agentIds,
    args.force ? ["accept-warnings"] : [],
  );
  const operationResult = yield* ConfigureAgents.remove
    .previewOrApply(candidate, execution, withdrawal)
    .pipe(Effect.mapError(failureToAppError));

  yield* emitOperationResult(operationResult, {
    recovery,
    suggestions: [
      {
        description: "Inspect configured agents",
        invocation: { command: ["agents", "list"], arguments: [] },
      },
    ],
  });
});

const removeConfig = {
  ids: Argument.String("id").pipe(
    Param.withDescription("Configured coding-agent IDs to remove"),
    Argument.atLeast(1),
  ),
  scope: scopeFlag,
  force: acceptWarningsFlag,
  preview: previewCapabilityFlag(),
  discardModified: discardModifiedFlag,
} as const;

export const removeCommand = Command.make(
  "remove",
  removeConfig,
  ({ ids, scope, force, preview, discardModified }) =>
    handleAgentsRemove({ ids: [...ids], force, preview }).pipe(
      withManagedOutputOverrides({ discardModified }),
      withWorkspace(scope),
      withRuntime(),
    ),
).pipe(
  withArgvTracking(removeConfig),
  withCommandCapabilities(previewableCapabilities("workspace")),
  Command.withDescription(
    "Remove agents and their AXM-managed files. Keep existing MCP and hook registrations",
  ),
  Command.withExamples([
    { command: "axm agents remove cursor", description: "Remove Cursor from this workspace" },
    {
      command: "axm agents remove cursor --preview",
      description: "Preview membership, file cleanup, and retained native registrations",
    },
  ]),
);
