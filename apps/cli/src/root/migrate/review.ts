import * as Effect from "effect/Effect";
import { Prompt } from "effect/cli";

import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import { ListExtensions } from "@agentxm/workspace-features/inspection";
import { MigrateDeprecated, type MigrationRow } from "@agentxm/workspace-features/lifecycle";
import {
  deriveOperationOutcome,
  recoverySwitch,
  type OperationResult,
} from "@agentxm/workspace-kernel/operations";
import { ReleaseAgePosture } from "@agentxm/workspace-kernel/resolution";
import { makeAppError } from "../../app-error/index.js";
import { failureToAppError } from "../../app-error/conversions.js";
import { inspectionFailureToAppError } from "../../feature-errors.js";
import { emitNoOpOutcome, emitOperationResult } from "../../operation-output.js";
import { withOperationLifecycle } from "../../operation-lifecycle.js";
import { withWorkspace } from "../../runtime.js";
import { actionList, ask, canPrompt, Output, writeGap } from "../../screen/index.js";
import { makePlanInvocation } from "../shared/confirmation-recovery.js";

const planName = "Migrate deprecated extensions";
const interactionError = () =>
  Effect.fail(makeAppError({ code: "internal", detail: "Could not read interaction settings." }));

const migrationPrompt = (rows: ReadonlyArray<MigrationRow>) =>
  actionList(
    "Deprecated extensions",
    rows.map((row) => ({
      title: row.source,
      detail: row.restriction ?? row.replacement ?? row.reason,
      actions: row.actions,
      recommended: row.recommended,
    })),
  );

const inventory = Effect.gen(function* () {
  const { items } = yield* ListExtensions.query({ filter: "deprecated" }).pipe(
    Effect.mapError(inspectionFailureToAppError),
  );
  const unknown = items.filter(
    (item) => item.source.kind === "registry" && item.assessment.state === "unknown",
  );
  if (unknown.length > 0) {
    return yield* makeAppError({
      code: "conflict",
      detail: `Could not check deprecation status for ${unknown.map((item) => item.fqn ?? item.name).join(", ")}. Run axm list --deprecated to inspect the Registry errors.`,
    });
  }
  return items.flatMap((item) =>
    item.fqn && "deprecation" in item.assessment
      ? [{ extensionRef: item.fqn, deprecation: item.assessment.deprecation }]
      : [],
  );
});

export const handleBatch = ({
  preview,
  all,
  offered,
}: {
  readonly preview: boolean;
  readonly all: boolean;
  readonly offered?: ReadonlyArray<MigrationRow> | undefined;
}) =>
  withOperationLifecycle(
    { mode: preview ? "preview" : "apply", planName },
    Effect.gen(function* () {
      const screen = yield* Output;
      const interactive = !all && !preview;
      if (
        interactive &&
        !(yield* canPrompt(screen).pipe(Effect.catchTag("ConfigError", interactionError)))
      ) {
        return yield* makeAppError({
          code: "usage",
          detail:
            "Use axm migrate --preview to inspect recommended changes, --all to apply them, or specify an extension.",
        });
      }
      const rows =
        offered ??
        (yield* MigrateDeprecated.review(yield* inventory).pipe(
          Effect.mapError(failureToAppError),
        ));
      const choices =
        interactive && rows.length > 0
          ? yield* ask(screen, migrationPrompt(rows), {
              message: "Review deprecated extensions",
            }).pipe(Effect.catchTag("ConfigError", interactionError))
          : undefined;
      if (interactive && rows.length > 0 && choices === undefined) return;
      if (choices !== undefined) yield* writeGap(screen);
      const candidate = yield* MigrateDeprecated.prepareBatch(rows, choices).pipe(
        Effect.mapError(failureToAppError),
      );
      if (candidate.execution === undefined) {
        yield* emitNoOpOutcome({
          planName,
          message: candidate.summary,
          planDescription: candidate.summary,
        });
        return;
      }
      const { execution, recovery } = yield* makePlanInvocation(
        { preview },
        {
          command: ["migrate"],
          arguments: [
            recoverySwitch("--all", all),
            recoverySwitch("--ignore-release-age", (yield* ReleaseAgePosture) === "ignore"),
          ],
        },
      );
      const operationResult = yield* MigrateDeprecated.previewOrApply(
        { execution: candidate.execution },
        execution,
      ).pipe(Effect.mapError(failureToAppError));
      yield* emitOperationResult(operationResult, { recovery });
    }),
  );

/** Reopen the settled workspace. Projection overwrite permissions stay with the update. */
export const offerMigrationReview =
  (scope: WorkspaceScope) => (operationResult: OperationResult | undefined) =>
    Effect.gen(function* () {
      if (operationResult === undefined || operationResult.mode !== "apply") return;
      const outcome = deriveOperationOutcome(operationResult);
      if (outcome !== "applied" && outcome !== "no-op") return;
      const notices = operationResult.units.flatMap((unit) =>
        (unit.warnings ?? []).filter((warning) => typeof warning !== "string"),
      );
      if (notices.length === 0) return;
      const screen = yield* Output;
      if (
        screen.quiet ||
        !(yield* canPrompt(screen).pipe(Effect.catchTag("ConfigError", interactionError)))
      )
        return;
      yield* Effect.gen(function* () {
        const rows = yield* MigrateDeprecated.review(notices).pipe(
          Effect.mapError(failureToAppError),
        );
        const managed = rows.filter((row) => row.actions.length === 1).length;
        const counts = [
          [rows.filter((row) => row.recommended === "replace").length, "to replace"],
          [rows.filter((row) => row.recommended === "remove").length, "to remove"],
          [rows.filter((row) => row.recommended === "keep").length - managed, "for manual review"],
          [managed, "managed separately"],
        ] as const;
        const message = `Review deprecated extensions? (${counts
          .filter(([n]) => n > 0)
          .map(([n, label]) => `${String(n)} ${label}`)
          .join(", ")})`;
        yield* writeGap(screen);
        if (
          yield* ask(screen, Prompt.Confirm({ message, initial: false }), { message }).pipe(
            Effect.catchTag("ConfigError", interactionError),
          )
        ) {
          yield* writeGap(screen);
          yield* handleBatch({ preview: false, all: false, offered: rows });
        }
      }).pipe(withWorkspace(scope));
    });
