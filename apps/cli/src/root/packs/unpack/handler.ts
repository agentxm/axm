import * as Effect from "effect/Effect";

import { PromoteAuthoredPack } from "@agentxm/workspace-features/lifecycle";

import { emitOperationResult } from "../../../operation-output.js";
import { toAppError } from "../../../app-error/conversions.js";
import { makePublicPositionalPlanInvocation } from "../../shared/confirmation-recovery.js";
import { withOperationLifecycle } from "../../../operation-lifecycle.js";

export interface UnpackHandlerArgs {
  readonly name: string;
  readonly preview: boolean;
}

/**
 * `axm packs unpack`: promote every member the named Pack contributed to a
 * direct declaration, then remove the Pack.
 */
export const handleUnpack = (args: UnpackHandlerArgs) =>
  withOperationLifecycle(
    {
      mode: args.preview ? "preview" : "apply",
      planName: "Unpack pack",
    },
    handleUnpackBody(args).pipe(
      Effect.catchTag("OperationRefused", (failure) => Effect.fail(toAppError(failure))),
    ),
  );

const handleUnpackBody = Effect.fn("UnpackPack.handle")(function* (args: UnpackHandlerArgs) {
  const candidate = yield* PromoteAuthoredPack.prepare({ name: args.name });
  const { execution, recovery } = yield* makePublicPositionalPlanInvocation(args, [args.name]);
  const operationResult = yield* PromoteAuthoredPack.previewOrApply(candidate, execution);
  yield* emitOperationResult(operationResult, { recovery });
});
