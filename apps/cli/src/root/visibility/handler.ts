/**
 * Rendering for whole-extension Registry visibility. Intent resolution, the
 * revision precondition, and authority kind belong to
 * `@agentxm/workspace-features/publishing`; this module parses inputs and renders.
 */

import * as Effect from "effect/Effect";

import { emitResult } from "../../screen/index.js";
import { visibilityChangeDoc, visibilityEvaluationDoc } from "./view.js";
import {
  VisibilityEvaluationSchema,
  type VisibilityMutationResult,
} from "@agentxm/registry-protocol/unstable/publish";
import {
  ManagePublishedVisibility,
  registryTransition,
} from "@agentxm/workspace-features/publishing";
import type { ExtensionVisibility } from "@agentxm/extension-model/unstable/extensions";
import { failureToAppError } from "../../app-error/conversions.js";
import { runRegistryTransition } from "../lifecycle/transition.js";
import { withLiveOperation } from "../../operation-lifecycle.js";

const emitEvaluation = (evaluation: typeof VisibilityEvaluationSchema.Type) =>
  Effect.gen(function* () {
    yield* emitResult(evaluation, VisibilityEvaluationSchema, () =>
      visibilityEvaluationDoc(evaluation),
    );
  });

const visibilityTransition =
  (action: "visibility-set" | "visibility-reconcile") =>
  ({
    registry,
    mutation: result,
  }: {
    readonly registry: string;
    readonly mutation: VisibilityMutationResult;
  }) => ({
    transition: registryTransition({
      action,
      registry,
      fqn: result.target,
      before: result.before,
      after: result.after,
      disposition: result.result === "already-satisfied" ? "already-current" : "changed",
      revision: result.revision,
      message:
        result.result === "already-satisfied"
          ? `${result.target} is already ${result.after}`
          : `Changed ${result.target} from ${result.before} to ${result.after}`,
    }),
    human: () => visibilityChangeDoc(result),
  });

export const handleVisibilityStatus = Effect.fn("Visibility.status")(function* (target: string) {
  yield* emitEvaluation(
    yield* withLiveOperation(
      { name: `Inspect visibility of ${target}`, mode: "query" },
      ManagePublishedVisibility.status(target),
    ),
  );
}, Effect.mapError(failureToAppError));

export const handleVisibilitySet = Effect.fn("Visibility.set")(function* (
  target: string,
  visibility: ExtensionVisibility,
) {
  yield* runRegistryTransition(
    `Set visibility of ${target}`,
    ManagePublishedVisibility.set({ target, visibility }),
    visibilityTransition("visibility-set"),
  );
}, Effect.mapError(failureToAppError));

export const handleVisibilityReconcile = Effect.fn("Visibility.reconcile")(function* (
  target: string,
) {
  yield* runRegistryTransition(
    `Reconcile visibility of ${target}`,
    ManagePublishedVisibility.reconcile({ target }),
    visibilityTransition("visibility-reconcile"),
  );
}, Effect.mapError(failureToAppError));
