import {
  publicRecoveryValue,
  recoveryOption,
  type OperationResult,
} from "@agentxm/workspace-kernel/operations";

import * as Effect from "effect/Effect";
import { Param, Command, Flag } from "effect/cli";

import { AdoptMcpServers } from "@agentxm/workspace-features/configuration";

import { scopeFlag } from "../../cli-flags/scope-flag.js";
import { withArgvTracking } from "../../cli-runtime/index.js";
import { failureToAppError } from "../../app-error/conversions.js";
import { emitOperationResult } from "../../operation-output.js";
import { extensionTypePresentation, inspectExtension } from "../extension-type-presentation.js";
import { withRuntime, withWorkspace } from "../../runtime.js";
import {
  previewCapabilityFlag,
  previewableCapabilities,
  withCommandCapabilities,
} from "../shared/command-capabilities.js";
import { makeConfirmationRecovery, makePlanInvocation } from "../shared/confirmation-recovery.js";
import { withOperationLifecycle } from "../../operation-lifecycle.js";

export interface McpsAdoptArgs {
  readonly name?: ReadonlyArray<string>;
  readonly preview: boolean;
}

const adoptedCount = (
  operationResult: OperationResult<unknown>,
  candidateCount: number,
): number => {
  const adoptionUnit = operationResult.units.find((unit) => unit.label.startsWith("Adopt "));
  return adoptionUnit?.state === "committed" ? candidateCount : 0;
};

export const handleMcpsAdopt = (args: McpsAdoptArgs) =>
  withOperationLifecycle(
    {
      mode: args.preview ? "preview" : "apply",
      planName: "Adopt MCP servers",
    },
    handleMcpsAdoptBody(args),
  );

const handleMcpsAdoptBody = Effect.fn("Mcps.adopt")(function* (args: McpsAdoptArgs) {
  const candidate = yield* AdoptMcpServers.prepare(args.name ?? []).pipe(
    Effect.mapError(failureToAppError),
  );
  const preflight = candidate.preflight;

  const { execution, recovery } = yield* makePlanInvocation(
    { preview: args.preview },
    yield* makeConfirmationRecovery(
      (args.name ?? []).map((name) => recoveryOption("--name", publicRecoveryValue(name))),
    ),
  );
  const operationResult = yield* AdoptMcpServers.previewOrApply(candidate, execution).pipe(
    Effect.mapError(failureToAppError),
  );
  const appliedCount = adoptedCount(operationResult, preflight.candidates.length);
  const adopted = appliedCount === 1 ? preflight.candidates[0] : undefined;
  // Uninstall removes native registrations and cannot undo adoption.
  const suggestions = [
    adopted === undefined
      ? extensionTypePresentation("mcp-server").inspect
      : inspectExtension("mcp-server", adopted.name),
  ];
  yield* emitOperationResult(operationResult, {
    recovery,
    suggestions,
    ...(preflight.candidates.length === 0 && preflight.conflicts.length === 0
      ? { message: "No unmanaged MCP servers adopted" }
      : {}),
    adoptions: {
      adopted: appliedCount,
      skipped: preflight.skipped.length,
      conflicting: preflight.conflicts.length,
    },
  });
});

const adoptConfig = {
  name: Flag.String("name").pipe(
    Flag.atLeast(0),
    Param.withDescription(
      "Select native names; any selected blocker prevents adoption of the batch",
    ),
  ),
  scope: scopeFlag,
  preview: previewCapabilityFlag(),
} as const;

export const adoptCommand = Command.make("adopt", adoptConfig, ({ scope, preview, name }) =>
  handleMcpsAdopt({ preview, name }).pipe(Effect.scoped, withWorkspace(scope), withRuntime()),
).pipe(
  withArgvTracking(adoptConfig),
  withCommandCapabilities(previewableCapabilities("workspace")),
  Command.withDescription("Adopt unmanaged MCP servers as inline settings entries"),
  Command.withExamples([
    {
      command: "axm mcps adopt",
      description: "Adopt unmanaged MCP servers from workspace and configured agent MCP configs",
    },
    {
      command: "axm mcps adopt --preview",
      description: "Preview unmanaged MCP server adoption",
    },
  ]),
);
