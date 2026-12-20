/**
 * The `upgrade` command adapter: read the running version, ask
 * CLI maintenance what the request selects, settle it as a preview or an
 * apply, and render the assessment as the machine document and the human
 * view.
 */

import {
  publicRecoveryValue,
  recoveryPositional,
  recoverySwitch,
  type FailureSuggestedAction,
} from "@agentxm/workspace-kernel/operations";

import {
  UpgradeFailed,
  UpgradeWorkingDirectory,
  prepareUpgrade,
  assessUpgrade,
  applyUpgrade,
} from "@agentxm/cli-maintenance/self-update/application";
import * as Effect from "effect/Effect";
import * as Struct from "effect/Struct";
import { projectResultSchema } from "../../cli-runtime/json-envelope.js";

import { HOMEBREW_FORMULA } from "@agentxm/cli-maintenance/self-update/adapters/native";
import {
  toUpgradeAssessment,
  UpgradeAssessmentResultSchema,
  type UpgradeAssessmentResult,
} from "@agentxm/cli-maintenance/self-update/adapters/cli";

import { ExitCode, makeAppError, type AppError } from "../../app-error/index.js";
import { Verbosity } from "../../cli-flags/index.js";
import { setCommandSemanticProperties, summarizeCommandOutcome } from "../../cli-runtime/index.js";
import { ExecutionDirectory } from "../../execution-directory.js";
import type { ResultVerdict } from "../../cli-runtime/result-completion.js";
import { emitResult } from "../../screen/index.js";

import { withLiveOperation } from "../../operation-lifecycle.js";
import { loadVersion } from "../../version.js";
import { suggestionsForCurrentWorkspace } from "../shared/scoped-command.js";
import { upgradeView } from "./view.js";

export const UpgradePayloadSchema = projectResultSchema(
  UpgradeAssessmentResultSchema,
  Struct.omit(["outcome"]),
);

/**
 * The capability may not import the envelope's suggestion type, so it restates
 * the fields it writes. Assignability alone lets a field the envelope does not
 * read pass unnoticed; this conversion also rejects every such field.
 */
const carriedSuggestions = <
  Carried extends FailureSuggestedAction & {
    readonly [Field in keyof Carried]: Field extends keyof FailureSuggestedAction ? unknown : never;
  },
>(
  suggestions: ReadonlyArray<Carried>,
): ReadonlyArray<FailureSuggestedAction> => suggestions;

/**
 * The capability chose the category and the sentence at construction, so the
 * envelope carries them over 1:1.
 */
const upgradeFailedToAppError = (error: UpgradeFailed): AppError =>
  makeAppError({
    code: error.category,
    detail: error.detail,
    ...(error.suggestions === undefined
      ? {}
      : { suggestions: carriedSuggestions(error.suggestions) }),
    ...(error.cause === undefined ? {} : { cause: error.cause }),
  });

export interface UpgradeHandlerArgs {
  readonly reinstall: boolean;
  /** Optional exact stable version. Omit to use the latest production release. */
  readonly requestedVersion?: string | undefined;
  /** Resolve and report the upgrade without performing it. */
  readonly preview?: boolean;
  /** Test/internal override for an observed local version. */
  readonly localVersion?: string | null;
}

const upgradeSuggestions = (
  result: UpgradeAssessmentResult,
): ReadonlyArray<FailureSuggestedAction> => {
  const upgrade = {
    command: ["upgrade"],
    arguments: [
      recoverySwitch("--reinstall", result.intent.reinstall),
      recoveryPositional(publicRecoveryValue(result.target.version)),
    ],
  };
  if (result.disposition === "previewed") {
    return [{ description: "Apply the previewed upgrade", invocation: upgrade }];
  }
  if (result.recovery.recommendedCommand !== null) {
    return [{ description: "Next safe action", cmd: result.recovery.recommendedCommand.display }];
  }
  switch (result.details.homebrewFailure) {
    case "target-formula-unavailable":
      return [
        { description: "Retry after Homebrew publishes the selected formula", invocation: upgrade },
      ];
    case "formula-ahead-of-target":
      return [
        {
          description: "Check which AXM version Homebrew offers before retrying",
        },
      ];
    case "formula-query-failed":
      return [
        {
          description: "Check which AXM version Homebrew offers",
          cmd: `brew info ${HOMEBREW_FORMULA}`,
        },
      ];
    case "refresh-failed":
    case "tap-query-failed":
    case "tap-preparation-failed":
    case "delegation-failed":
      return [{ description: "Fix the Homebrew error before retrying" }];
    case "manager-version-unchanged":
    case "manager-version-mismatch":
      return [
        {
          description: "Check which version of AXM Homebrew installed and linked",
          cmd: `brew info ${HOMEBREW_FORMULA}`,
        },
      ];
    case "path-version-unavailable":
    case "path-version-mismatch":
    case "manager-path-disagreement":
      return [{ description: "Check which AXM executable your shell is using" }];
    case null:
      break;
  }
  if (
    result.disposition === "upgraded" ||
    result.disposition === "reinstalled" ||
    result.disposition === "already-current"
  ) {
    return [
      {
        description: "Check whether the official AXM skill matches this CLI version",
        invocation: { command: ["lint"], arguments: [] },
      },
    ];
  }
  return [{ description: "Verify installed version", cmd: "axm --version" }];
};

const upgradeCompletion = (result: UpgradeAssessmentResult): ResultVerdict => ({
  outcome: result.outcome,
  exitCode:
    result.outcome === "failed" || result.outcome === "indeterminate"
      ? ExitCode.Issues
      : ExitCode.Success,
});

export const handleUpgrade = Effect.fn("Upgrade.handle")(function* (args: UpgradeHandlerArgs) {
  const verbosity = yield* Verbosity;
  const executionDirectory = yield* ExecutionDirectory;
  const preview = args.preview === true;
  const request = {
    reinstall: args.reinstall,
    localVersion: args.localVersion === undefined ? loadVersion() : args.localVersion,
    ...(args.requestedVersion === undefined ? {} : { requestedVersion: args.requestedVersion }),
  };

  // Detection, release selection, availability, and the upgrade itself are
  // the units of one observed operation; assessment and rendering follow it.
  const result = yield* withLiveOperation(
    {
      name: preview ? "Preview AXM upgrade" : "Upgrade AXM",
      mode: preview ? "preview" : "apply",
    },
    (preview
      ? assessUpgrade(request)
      : prepareUpgrade(request).pipe(Effect.flatMap(applyUpgrade))
    ).pipe(
      Effect.provideService(UpgradeWorkingDirectory, { path: executionDirectory.path }),
      Effect.map(toUpgradeAssessment),
      Effect.mapError(upgradeFailedToAppError),
    ),
    upgradeCompletion,
  );

  yield* setCommandSemanticProperties(
    summarizeCommandOutcome({
      outcome: result.outcome,
      subjectType: "unknown",
      sourceKind: "git",
      appliedCount: result.outcome === "applied" ? 1 : 0,
      failedCount: result.outcome === "failed" || result.outcome === "indeterminate" ? 1 : 0,
      blockedCount: result.outcome === "failed" ? 1 : 0,
    }),
  );
  const suggestions = yield* suggestionsForCurrentWorkspace(upgradeSuggestions(result));
  return yield* emitResult(
    result,
    UpgradePayloadSchema,
    () => upgradeView(result, verbosity.level, suggestions),
    {
      suggestions,
    },
  );
});
