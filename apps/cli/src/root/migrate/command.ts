import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { Param, Argument, Command, Flag } from "effect/cli";

import { MigrateDeprecated } from "@agentxm/workspace-features/lifecycle";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { ignoreReleaseAgeFlag, previewFlag } from "../../cli-flags/index.js";
import { scopeFlag } from "../../cli-flags/scope-flag.js";
import {
  withArgvTracking,
  setCommandSemanticProperties,
  summarizeCommandOutcome,
} from "../../cli-runtime/index.js";
import { makeAppError } from "../../app-error/index.js";
import { failureToAppError } from "../../app-error/conversions.js";
import { emitOperationResolution, operationResolutionSummary } from "../../operation-output.js";
import { withOperationLifecycle } from "../../operation-lifecycle.js";
import { withReleaseAgePosture, withRuntime, withWorkspace } from "../../runtime.js";
import { withCommandCapabilities } from "../shared/command-capabilities.js";
import { makePublicPositionalPlanInvocation } from "../shared/confirmation-recovery.js";
import { handleBatch } from "./review.js";

const config = {
  fqn: Argument.String("extension").pipe(
    Param.withDescription(
      "Full name of a deprecated Registry extension. Omit to review the workspace.",
    ),
    Argument.optional,
  ),
  all: Flag.Boolean("all").pipe(
    Param.withDescription(
      "Apply recommended replacements and obsolete removals without opening the picker",
    ),
    Param.withDefault(false),
  ),
  scope: scopeFlag,
  preview: previewFlag,
  ignoreReleaseAge: ignoreReleaseAgeFlag,
} as const;

const handleMigrate = (fqn: string, preview: boolean) =>
  withOperationLifecycle(
    { mode: preview ? "preview" : "apply", planName: `Migrate ${fqn}` },
    Effect.gen(function* () {
      const candidate = yield* MigrateDeprecated.prepare(fqn).pipe(
        Effect.mapError(failureToAppError),
      );
      const { execution, recovery } = yield* makePublicPositionalPlanInvocation({ preview }, [fqn]);
      const resolution = yield* MigrateDeprecated.previewOrApply(candidate, execution).pipe(
        Effect.mapError(failureToAppError),
      );
      yield* setCommandSemanticProperties(
        summarizeCommandOutcome(operationResolutionSummary(resolution, { sourceKind: "registry" })),
      );
      if (deriveOperationOutcome(resolution) !== "no-op") {
        yield* emitOperationResolution(resolution, { recovery });
      }
    }),
  );

export const migrateCommand = Command.make(
  "migrate",
  config,
  ({ fqn, scope, preview, all, ignoreReleaseAge }) =>
    (Option.isNone(fqn)
      ? handleBatch({ preview, all })
      : all
        ? Effect.fail(
            makeAppError({ code: "usage", detail: "--all cannot be combined with an extension." }),
          )
        : handleMigrate(fqn.value, preview)
    ).pipe(withReleaseAgePosture(ignoreReleaseAge), withWorkspace(scope), withRuntime()),
).pipe(
  withArgvTracking(config),
  withCommandCapabilities({
    preview: true,
    preapproval: null,
    trust: [],
    inputs: "explicit-or-interactive-selection",
    effect: "workspace",
  }),
  Command.withDescription(
    "Review deprecated extensions, install replacements or remove obsolete installations",
  ),
  Command.withShortDescription("Review, replace or remove deprecated extensions"),
  Command.withExamples([
    {
      command: "axm migrate",
      description: "Choose which deprecated extensions to replace, remove or keep",
    },
    { command: "axm migrate --preview", description: "Preview all recommended migrations" },
    {
      command: "axm migrate --all",
      description: "Apply recommended migrations and keep manual choices",
    },
    { command: "axm migrate @acme/skills/review --preview", description: "Preview migration" },
    { command: "axm migrate @acme/skills/review", description: "Apply migration" },
  ]),
);
