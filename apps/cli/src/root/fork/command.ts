import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { Param, Argument, Command, Flag } from "effect/cli";

import { ForkExtension, forkExtensionPlanName } from "@agentxm/workspace-features/authoring";
import {
  credentialFreeLocatorRecoveryValue,
  publicRecoveryValue,
  recoveryOption,
  recoveryPositional,
  recoverySwitch,
} from "@agentxm/workspace-kernel/operations";

import { withArgvTracking } from "../../cli-runtime/index.js";
import { failureToAppError } from "../../app-error/conversions.js";
import { emitOperationResult } from "../../operation-output.js";
import { withRuntime, withWorkspace } from "../../runtime.js";
import {
  previewCapabilityFlag,
  previewableCapabilities,
  withCommandCapabilities,
} from "../shared/command-capabilities.js";
import { makeConfirmationRecovery, makePlanInvocation } from "../shared/confirmation-recovery.js";
import { withOperationLifecycle } from "../../operation-lifecycle.js";

export interface ForkHandlerArgs {
  readonly source: string;
  readonly target: string;
  readonly from: Option.Option<string>;
  readonly enable: boolean;
  readonly preview: boolean;
}

const handleFork = (args: ForkHandlerArgs) =>
  withOperationLifecycle(
    {
      mode: args.preview ? "preview" : "apply",
      planName: forkExtensionPlanName,
    },
    handleForkBody(args),
  );

const handleForkBody = Effect.fn("Fork.handle")(function* (args: ForkHandlerArgs) {
  const candidate = yield* ForkExtension.prepare({
    source: args.source,
    target: args.target,
    from: args.from,
    enable: args.enable,
  }).pipe(Effect.mapError(failureToAppError));

  const { execution, recovery } = yield* makePlanInvocation(
    { preview: args.preview },
    yield* makeConfirmationRecovery([
      ...Option.match(args.from, {
        onNone: () => [],
        onSome: (value) => [recoveryOption("--source-extension", publicRecoveryValue(value))],
      }),
      recoverySwitch("--enable", args.enable),
      recoveryPositional(credentialFreeLocatorRecoveryValue(args.source)),
      recoveryPositional(publicRecoveryValue(args.target)),
    ]),
  );
  const operationResult = yield* ForkExtension.previewOrApply(candidate, execution).pipe(
    Effect.mapError(failureToAppError),
  );
  yield* emitOperationResult(operationResult, {
    recovery,
    ...(candidate.notice === undefined ? {} : { note: candidate.notice }),
  });
});

const config = {
  source: Argument.String("source").pipe(
    Param.withDescription(
      "AXM extension from a registry FQN, Git locator, path, or workspace source",
    ),
  ),
  target: Argument.String("extension").pipe(Param.withDescription("New target FQN")),
  from: Flag.String("source-extension").pipe(
    Param.withDescription("Extension FQN to fork when the source contains several extensions"),
    Flag.optional,
  ),
  enable: Flag.Boolean("enable").pipe(
    Param.withDescription("Enable and sync a newly forked extension"),
    Param.withDefault(false),
  ),
  preview: previewCapabilityFlag(),
} as const;

export const forkCommand = Command.make("fork", config, (parsed) =>
  handleFork(parsed).pipe(Effect.scoped, withWorkspace("project"), withRuntime()),
).pipe(
  withArgvTracking(config),
  withCommandCapabilities(previewableCapabilities("authored-source")),
  Command.withDescription("Fork a managed AXM extension into project-workspace authorship"),
  Command.withShortDescription("Fork a managed extension into project authorship"),
  Command.withExamples([
    {
      command: "axm fork @acme/skills/review @me/skills/review-custom",
      description: "Fork a registry skill as a disabled workspace-authored extension",
    },
    {
      command:
        "axm fork ./extensions @me/hooks/check-policy --source-extension @acme/hooks/check-policy --enable",
      description: "Fork one extension from a local collection and enable it",
    },
  ]),
);
