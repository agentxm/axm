/**
 * Driving the instruction-management use case from this package's own tests
 * and specifications: settle a request, then apply or preview the candidate
 * it produced. A request the workspace already satisfies settles as
 * `Unchanged` and is returned as it is.
 */

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as PlatformError from "effect/PlatformError";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";

import { deriveOperationOutcome, previewPlanExecution } from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";

import { ManageInstructions, type ManageInstructionsRequest } from "./manage-instructions.js";

const run = (request: ManageInstructionsRequest, mode: "apply" | "preview") =>
  Effect.gen(function* () {
    const candidate = yield* ManageInstructions.prepare(request);
    if (candidate._tag === "Unchanged") return candidate;
    const operationResult = yield* ManageInstructions.previewOrApply(
      candidate,
      mode === "apply" ? preapprovedPlanExecution : previewPlanExecution,
    );
    return { candidate, operationResult, outcome: deriveOperationOutcome(operationResult) };
  });

export const applyInstructionsRequest = (request: ManageInstructionsRequest) =>
  run(request, "apply");

export const previewInstructionsRequest = (request: ManageInstructionsRequest) =>
  run(request, "preview");

/** A platform whose symlink creation is refused, so aliases fall back to copies. */
export const makeSymlinkRefusingPlatform = () => {
  const rejectedSymlinkTargets: Array<string> = [];
  const layer = Layer.provide(
    Layer.effect(
      FileSystem.FileSystem,
      Effect.map(FileSystem.FileSystem, (filesystem) => ({
        ...filesystem,
        symlink: (_fromPath: string, toPath: string) =>
          Effect.gen(function* () {
            rejectedSymlinkTargets.push(toPath);
            return yield* PlatformError.systemError({
              _tag: "PermissionDenied",
              module: "FileSystem",
              method: "symlink",
              pathOrDescriptor: toPath,
              description: "This fixture exercises instruction-copy fallback.",
            });
          }),
      })),
    ),
    NativePlatformTest,
  );
  return {
    rejectedSymlinkTargets,
    layer: Layer.provideMerge(layer, NativePlatformTest),
  };
};
