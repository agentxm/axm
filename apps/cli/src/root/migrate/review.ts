import * as Effect from "effect/Effect";
import { Verbosity } from "../../cli-flags/index.js";
import { currentWorkspaceScoping } from "../shared/scoped-command.js";
import { lifecycleDoc, migrationCommand, type LifecycleNotice } from "./notices.js";
import { previouslyKept, rememberKeep } from "./acknowledgements.js";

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
import {
  emitNoOpOutcome,
  emitOperationResult,
  type EmitOperationResultOptions,
} from "../../operation-output.js";
import { withOperationLifecycle } from "../../operation-lifecycle.js";
import { withWorkspace } from "../../runtime.js";
import {
  actionList,
  ask,
  canPrompt,
  count,
  conditionDoc,
  invocation,
  Output,
  writeGap,
  writeNote,
} from "../../screen/index.js";
import { makePlanInvocation } from "../shared/confirmation-recovery.js";

const planName = "Migrate deprecated extensions";
const interactionError = () =>
  Effect.fail(makeAppError({ code: "internal", detail: "Could not read interaction settings." }));

const migrationPrompt = (rows: ReadonlyArray<MigrationRow>) =>
  actionList(
    "Deprecated extensions",
    rows.map((row) => ({
      title: row.source,
      detail:
        row.restriction ??
        (row.installedReplacement
          ? `${row.replacement} already installed`
          : (row.replacement ?? row.reason)),
      actions: row.actions,
      recommended: row.recommended,
    })),
  );

const inventory = Effect.gen(function* () {
  const { items } = yield* ListExtensions.query({ filter: "lifecycle" }).pipe(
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
  return items.flatMap((item): LifecycleNotice[] => {
    if (!item.fqn) return [];
    const extensionRef = item.fqn;
    return [
      ...("deprecation" in item.assessment
        ? [{ extensionRef, deprecation: item.assessment.deprecation }]
        : []),
      ...("archival" in item.assessment
        ? [{ extensionRef, archival: item.assessment.archival }]
        : []),
    ];
  });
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
      const editable = rows.filter((row) => row.actions.length > 1);
      if (interactive && editable.length > 0 && editable.length < rows.length) {
        yield* writeNote(screen, [
          conditionDoc({
            tone: "info",
            title: "Kept",
            body: rows
              .filter((row) => row.actions.length === 1)
              .map((row) => row.source + ", " + (row.restriction ?? row.reason)),
          }),
        ]);
      }
      const single = editable.length === 1 && editable[0]?.recommended === "remove";
      const choices =
        !interactive || editable.length === 0
          ? undefined
          : single
            ? ["remove" as const]
            : yield* ask(screen, migrationPrompt(editable), {
                message: "Review deprecated extensions",
              }).pipe(Effect.catchTag("ConfigError", interactionError));
      if (interactive && editable.length && choices === undefined) {
        if (offered) yield* reviewLater("Update complete. Migration cancelled.");
        return;
      }
      if (choices !== undefined && !single) yield* writeGap(screen);
      const selected = choices === undefined ? rows : editable;
      const kept = selected.filter((_, index) => choices?.[index] === "keep");
      const candidate = yield* MigrateDeprecated.prepareBatch(selected, choices).pipe(
        Effect.mapError(failureToAppError),
      );
      if (candidate.execution === undefined) {
        yield* rememberChoices(kept);
        if (offered) {
          yield* reviewLater(
            `Update complete. Kept ${count(kept.length, "deprecated extension")}.`,
          );
          return;
        }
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
      const outcome = deriveOperationOutcome(operationResult);
      if (outcome === "applied" || outcome === "no-op") yield* rememberChoices(kept);
      if (operationResult.declined && offered) {
        if (single && !operationResult.confirmationDismissed) yield* rememberChoices(editable);
        yield* reviewLater(
          `Update complete. Kept ${count(editable.length, "deprecated extension")}.`,
        );
        return;
      }
      yield* emitOperationResult(operationResult, { recovery });
      if (offered && outcome !== "applied" && outcome !== "no-op") yield* updatePreserved;
    }),
  );

const rememberChoices = (rows: ReadonlyArray<MigrationRow>) =>
  Effect.gen(function* () {
    if (rows.length === 0) return;
    const saved = yield* Effect.forEach(rows, rememberKeep);
    if (saved.includes(false))
      yield* writeNote(yield* Output, [
        conditionDoc({ tone: "info", title: "Could not save this choice. AXM may ask again." }),
      ]);
  });

const reviewLater = (message: string) =>
  Effect.gen(function* () {
    const command = migrationCommand(yield* currentWorkspaceScoping);
    yield* writeNote(yield* Output, [
      conditionDoc({
        tone: "info",
        title: message,
        body: command === undefined ? [] : [[...invocation(command), { text: " to review later" }]],
      }),
    ]);
  });

const updatePreserved = Effect.gen(function* () {
  yield* writeNote(yield* Output, [
    conditionDoc({
      tone: "info",
      title: "Migration incomplete. Your completed updates are preserved.",
    }),
  ]);
});

/** Only a successful interactive update hands its notices to the next screen. */
export const emitUpdateResult = (result: OperationResult, options: EmitOperationResultOptions) =>
  Effect.gen(function* () {
    const screen = yield* Output;
    const notices = result.units.flatMap((unit) =>
      (unit.warnings ?? []).filter((item) => typeof item !== "string"),
    );
    const outcome = deriveOperationOutcome(result);
    const deferLifecycle =
      result.mode === "apply" &&
      (outcome === "applied" || outcome === "no-op") &&
      notices.some((notice) => "deprecation" in notice) &&
      !screen.quiet &&
      (yield* canPrompt(screen).pipe(Effect.catchTag("ConfigError", interactionError)));
    yield* emitOperationResult(result, { ...options, deferLifecycle });
    return deferLifecycle ? notices : undefined;
  });

/** Reopen the settled workspace. Projection overwrite permissions stay with the update. */
export const offerMigrationReview =
  (scope: WorkspaceScope) => (notices: ReadonlyArray<LifecycleNotice> | undefined) =>
    Effect.gen(function* () {
      if (notices === undefined) return;
      const screen = yield* Output;
      yield* Effect.gen(function* () {
        const rows = yield* MigrateDeprecated.review(notices).pipe(
          Effect.mapError(failureToAppError),
        );
        const kept = yield* Effect.filter(rows, previouslyKept);
        const pending = rows.filter((row) => !kept.includes(row));
        const verbosity = yield* Verbosity;
        const visible = notices.filter(
          (notice) =>
            verbosity.isAtLeast("verbose") ||
            !kept.some(
              (row) =>
                row.source === notice.extensionRef ||
                ("archival" in notice &&
                  row.members.some((member) => member.name === notice.extensionRef)),
            ),
        );
        yield* writeGap(screen);
        if (visible.length)
          yield* writeNote(
            screen,
            lifecycleDoc(visible, yield* currentWorkspaceScoping, verbosity.level, rows),
          );
        const actionable = pending.filter(
          (row) => row.actions.length > 1 && row.recommended !== "keep",
        );
        if (actionable.length === 0) {
          if (pending.some((row) => row.actions.length > 1))
            yield* reviewLater("Kept for manual review.");
          else if (kept.length)
            yield* reviewLater(count(kept.length, "previously reviewed deprecation"));
          return;
        }
        yield* writeGap(screen);
        yield* handleBatch({ preview: false, all: false, offered: actionable });
      }).pipe(
        withWorkspace(scope),
        Effect.tapError(() => updatePreserved),
      );
    });
