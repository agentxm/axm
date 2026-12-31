import { emitUpdateResult } from "../migrate/review.js";
import {
  type FailureSuggestedAction,
  operationPresentation,
  publicRecoveryValue,
  recoveryPositional,
  recoveryOption,
  renderCommandInvocation,
  recoverySwitch,
  type CommandInvocation,
} from "@agentxm/workspace-kernel/operations";
import { SETTINGS_FILENAME } from "@agentxm/extension-model/unstable/workspace-files";
import { WELL_KNOWN_INDEX_PATH } from "@agentxm/extension-model/unstable/sources/http-artifact";
import { Verbosity } from "../../cli-flags/index.js";
import { Output, conditionDoc, invocation, writeNote } from "../../screen/index.js";
import { commandForScope, currentWorkspaceScoping } from "../shared/scoped-command.js";
import { recordSkillInstalls } from "../../cli-runtime/index.js";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import {
  UpdateExtensions,
  WORKSPACE_UPDATE_ATOMICITY,
  type ConfiguredUpdateSelector,
  type WorkspaceUpdatableType,
} from "@agentxm/workspace-features/lifecycle";
import { PACK_CONSTRAINT_CONFLICT_BLOCKER_ID } from "@agentxm/extension-kinds/packs";
import { ReleaseAgePosture } from "@agentxm/workspace-kernel/resolution";

import {
  emitNoOpOutcome,
  retryCanHelp,
  type OperationRecoveryContext,
} from "../../operation-output.js";
import { INSPECT_INSTALLED } from "../suggested-actions.js";
import { toAppError } from "../../app-error/conversions.js";
import {
  makeConfirmationRecovery,
  makePlanInvocation,
  narrowUpdateNames,
  retrySuggestion,
} from "../shared/confirmation-recovery.js";
import { withOperationLifecycle } from "../../operation-lifecycle.js";

interface WorkspaceUpdateFlags {
  readonly preview: boolean;
  readonly reinstall?: boolean;
}

/**
 * What the sweep offers next. A constraint contradiction is a choice to make,
 * not a step to repeat, so it names the declarations that disagree; a sweep
 * that settled everything offers only the inventory; and anything else offers
 * the invocation again only where a rerun would actually settle it, so a
 * failure no rerun can change names nothing here. Settled units are no-ops
 * on a rerun, so the invocation is safe to repeat; the root route takes no
 * name selection and repeats the whole sweep, while a typed route is narrowed to
 * the units that are still waiting.
 */
const updateSuggestions =
  (args: {
    readonly type: Option.Option<WorkspaceUpdatableType>;
    readonly recovery: CommandInvocation;
    readonly constraintRefused: boolean;
  }) =>
  ({ unsettled }: OperationRecoveryContext): ReadonlyArray<FailureSuggestedAction> => {
    if (args.constraintRefused) {
      return [
        {
          description:
            "Review the conflicting pack requirements and choose compatible version ranges",
          invocation: {
            command: ["packs", "list"],
            arguments: [recoverySwitch("--verbose", true)],
          },
        },
      ];
    }
    if (unsettled.length === 0) return [INSPECT_INSTALLED];
    if (!retryCanHelp(unsettled)) return [];
    return [
      retrySuggestion(
        Option.isNone(args.type)
          ? "Check all configured extensions again after resolving the failures"
          : unsettled.length === 1
            ? "Try the extension that did not update again"
            : "Try the extensions that did not update again",
        Option.isNone(args.type) ? args.recovery : narrowUpdateNames(args.recovery, unsettled),
      ),
    ];
  };

export interface WorkspaceUpdateHandlerArgs {
  readonly planName: string;
  readonly flags: WorkspaceUpdateFlags;
  /** A selector to narrow the sweep; omit to update every configured entry. */
  readonly selector?: ConfiguredUpdateSelector;
}

export const handleWorkspaceUpdate = (args: WorkspaceUpdateHandlerArgs) =>
  withOperationLifecycle(
    {
      mode: args.flags.preview ? "preview" : "apply",
      planName: args.planName,
      productActivity: { activity: "update", activationEligible: false },
      declaredAtomicity: WORKSPACE_UPDATE_ATOMICITY,
      presentation: operationPresentation(
        { imperative: "update", past: "Updated", gerund: "Updating" },
        args.selector?.resourceType,
      ),
    },
    handleWorkspaceUpdateBody(args).pipe(
      Effect.catchTag("OperationRefused", (failure) => Effect.fail(toAppError(failure))),
    ),
  );

const handleWorkspaceUpdateBody = Effect.fn("Update.handleConfigured")(function* (
  args: WorkspaceUpdateHandlerArgs,
) {
  const candidate = yield* UpdateExtensions.prepare({
    kind: "configured",
    reinstall: args.flags.reinstall === true,
    planName: args.planName,
    planDescription: Option.none(),
    ...(args.selector === undefined ? {} : { selector: args.selector }),
  });

  let note: string | undefined;
  if ("inlineNotice" in candidate) {
    const { scope, routes, directory } = yield* currentWorkspaceScoping;
    const sync = renderCommandInvocation(
      commandForScope({ command: ["sync"], arguments: [] }, scope, routes, directory),
    );
    note = `${candidate.inlineNotice} Edit ${SETTINGS_FILENAME} and ${sync === undefined ? "sync this workspace" : `run ${sync}`} to apply changes.`;
  }
  if (candidate.outcome === "nothing-configured") {
    yield* emitNoOpOutcome({
      context: { subjectType: candidate.subjectType, sourceKind: "workspace" },
      planName: args.planName,
      message: note ?? candidate.message,
    });
    return;
  }

  if (candidate.outcome === "planned" && candidate.legacySkillIndexes?.length) {
    const screen = yield* Output;
    if (!screen.machine && !screen.quiet && (yield* Verbosity).isAtLeast("verbose")) {
      const { scope, routes, directory } = yield* currentWorkspaceScoping;
      for (const { name, origin, files } of candidate.legacySkillIndexes) {
        const source = origin + WELL_KNOWN_INDEX_PATH + "#skill=" + encodeURIComponent(name);
        const preview = renderCommandInvocation(
          commandForScope(
            {
              command: ["skills", "install"],
              arguments: [
                recoveryOption("--skill", publicRecoveryValue(name)),
                recoverySwitch("--preview", true),
                recoveryPositional(publicRecoveryValue(source)),
              ],
            },
            scope,
            routes,
            directory,
          ),
        );
        if (preview === undefined) continue;
        yield* writeNote(screen, [
          conditionDoc({
            tone: "info",
            title: `Checked ${files} ${files === 1 ? "file" : "files"} for skills/${name} using the legacy index`,
            body: [
              "If the publisher offers a modern index, preview a source switch with",
              invocation(preview),
            ],
          }),
        ]);
      }
    }
  }

  const posture = yield* ReleaseAgePosture;
  const { execution, recovery } = yield* makePlanInvocation(
    { preview: args.flags.preview },
    yield* makeConfirmationRecovery([
      recoverySwitch("--reinstall", args.flags.reinstall === true),
      recoverySwitch("--ignore-release-age", posture === "ignore"),
      ...(candidate.outcome === "planned" ? (candidate.selectedNames ?? []) : []).map((name) =>
        recoveryPositional(publicRecoveryValue(name)),
      ),
    ]),
  );
  const { operationResult, installedSkills } = yield* UpdateExtensions.previewOrApply(
    candidate,
    execution,
  );
  yield* recordSkillInstalls(installedSkills);
  // A constraint contradiction is a choice to make, not a step to repeat:
  // point at the declarations that disagree instead of implying a rerun or a
  // sync would settle them.
  const constraintRefused = operationResult.units.some(
    (unit) => unit.blocking?.reference === PACK_CONSTRAINT_CONFLICT_BLOCKER_ID,
  );
  return yield* emitUpdateResult(operationResult, {
    context: { subjectType: candidate.subjectType, sourceKind: "workspace" },
    recovery,
    ...(note === undefined ? {} : { note }),
    suggestions: updateSuggestions({
      type: Option.fromUndefinedOr(args.selector?.resourceType),
      recovery,
      constraintRefused,
    }),
  });
});
