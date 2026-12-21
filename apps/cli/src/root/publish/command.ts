import { canPrompt, OutputWriteFailed, Output } from "../../screen/index.js";
import { LearnMore, formatLearnMore } from "../../formatter.js";
import { ownerHandleFlag } from "../../cli-flags/owner-handle.js";

import * as Clock from "effect/Clock";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import { ExecutionDirectory } from "../../execution-directory.js";
import * as Option from "effect/Option";
import { Param, Argument, Command, Flag } from "effect/cli";

import { AppError } from "../../app-error/index.js";
import { acceptWarningsFlag, registryFlag } from "../../cli-flags/index.js";
import {
  processOutcome,
  recordCommandCompletion,
  withArgvTracking,
} from "../../cli-runtime/index.js";
import { withLiveOperation } from "../../operation-lifecycle.js";
import {
  ResolvePlanInteraction,
  type ResolvePlanInteractionService,
  publicRecoveryValue,
  recoveryOption,
  recoveryPositional,
  recoverySwitch,
  renderCommandInvocation,
} from "@agentxm/workspace-kernel/operations";
import {
  PublishExtensions,
  normalizePublishResult,
  selectableTypes,
  type PublishOutcome,
  type PublishRequest,
} from "@agentxm/workspace-features/publishing";
import type { ExtensionVisibility } from "@agentxm/extension-model/unstable/extensions";
import {
  explicitGlobalArguments,
  makeConfirmationRecovery,
  makePlanInvocation,
} from "../shared/confirmation-recovery.js";
import {
  previewCapabilityFlag,
  previewableCapabilities,
  withCommandCapabilities,
} from "../shared/command-capabilities.js";
import { failureToAppError } from "../../app-error/conversions.js";
import { type OperationVerdict } from "../../operation-exit-code.js";
import { operationNextActions } from "../../operation-output.js";
import { suggestionsForCurrentWorkspace } from "../shared/scoped-command.js";
import { type WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";

import { emitPublishResult } from "./result.js";
import { withRuntime, withWorkspace } from "../../runtime.js";
import { backfillFlag } from "../shared/publish-flags.js";

/** The CLI-supplied inputs a publish invocation carries beyond the request. */
export interface RootPublishHandlerArgs {
  readonly from?: string;
  readonly extensionVersion?: string;
  readonly fileInclude?: ReadonlyArray<string>;
  readonly fileExclude?: ReadonlyArray<string>;
  readonly selectors: ReadonlyArray<string>;
  readonly owners: ReadonlyArray<string>;
  readonly types: ReadonlyArray<(typeof selectableTypes)[number]>;
  readonly excludes: ReadonlyArray<string>;
  readonly registry: Option.Option<string>;
  readonly backfill: boolean;
  readonly acceptWarnings: boolean;
  readonly preview: boolean;
  readonly scope: WorkspaceScope;
  readonly visibility: Option.Option<ExtensionVisibility>;
  readonly includeDependencies: boolean;
}

/**
 * The exact command that continues an unsettled publish. Recovery-command
 * rendering is an application concern: it spells this CLI's flags.
 */
export const makeExactPublishRecovery = (
  args: Pick<
    RootPublishHandlerArgs,
    | "registry"
    | "backfill"
    | "visibility"
    | "acceptWarnings"
    | "from"
    | "extensionVersion"
    | "fileInclude"
    | "fileExclude"
  >,
  candidateFqns: ReadonlyArray<string>,
) =>
  makeConfirmationRecovery([
    ...Option.match(args.registry, {
      onNone: () => [],
      onSome: (registryName) => [recoveryOption("--registry", publicRecoveryValue(registryName))],
    }),
    ...(args.from === undefined ? [] : [recoveryOption("--path", publicRecoveryValue(args.from))]),
    ...(args.extensionVersion === undefined
      ? []
      : [recoveryOption("--extension-version", publicRecoveryValue(args.extensionVersion))]),
    ...(args.fileInclude ?? []).map((pattern) =>
      recoveryOption("--include-path", publicRecoveryValue(pattern)),
    ),
    ...(args.fileExclude ?? []).map((pattern) =>
      recoveryOption("--exclude-path", publicRecoveryValue(pattern)),
    ),
    recoverySwitch("--backfill", args.backfill),
    recoverySwitch("--accept-warnings", args.acceptWarnings),
    ...Option.match(args.visibility, {
      onNone: () => [],
      onSome: (visibility) => [recoveryOption("--visibility", publicRecoveryValue(visibility))],
    }),
    ...candidateFqns.map((fqn) => recoveryPositional(publicRecoveryValue(fqn))),
  ]);

const publishRequest = (args: RootPublishHandlerArgs, unattended: boolean): PublishRequest => ({
  ...(args.from === undefined ? {} : { from: args.from }),
  ...(args.extensionVersion === undefined ? {} : { extensionVersion: args.extensionVersion }),
  ...(args.fileInclude === undefined ? {} : { fileInclude: args.fileInclude }),
  ...(args.fileExclude === undefined ? {} : { fileExclude: args.fileExclude }),
  selectors: args.selectors,
  owners: args.owners,
  types: args.types,
  excludes: args.excludes,
  registry: args.registry,
  backfill: args.backfill,
  acceptWarnings: args.acceptWarnings,
  preview: args.preview,
  scope: args.scope === "user" ? "user" : "project",
  visibility: args.visibility,
  includeDependencies: args.includeDependencies,
  unattended,
});

/**
 * The settled verdict a publish disposition states, read by the one
 * outcome-to-exit mapping every operation exits through: a plan the feature
 * stopped before execution is a blocked operation, a run that failed is a
 * failed one, and an external termination is an interruption.
 */
const dispositionVerdict = (disposition: PublishOutcome["disposition"]): OperationVerdict => {
  switch (disposition._tag) {
    case "Completed":
      return {};
    case "Interrupted":
      return { interruption: { signal: disposition.signal } };
    case "Failed":
      return {
        failure: disposition.failure,
        ...(disposition.blocking === undefined ? {} : { blocking: disposition.blocking }),
      };
  }
};

/** Render the feature's outcome, then terminate the way it says to. */
const reportPublishOutcome = Effect.fn("Publish.report")(function* (
  args: RootPublishHandlerArgs,
  outcome: PublishOutcome,
  startedAtNanos: bigint,
) {
  const recovery =
    outcome.recovery === undefined
      ? undefined
      : yield* Effect.gen(function* () {
          const base = yield* makeExactPublishRecovery(
            args,
            outcome.recovery?.remainingItems ?? [],
          );
          const cmd = renderCommandInvocation({
            ...base,
            arguments: [
              ...base.arguments,
              ...(yield* explicitGlobalArguments),
              recoverySwitch("--preview", args.preview),
            ],
          });
          return cmd === undefined
            ? undefined
            : {
                description: outcome.recovery?.description ?? "",
                cmd,
                remainingItems: outcome.recovery?.remainingItems ?? [],
                blockedDependents: outcome.recovery?.blockedDependents ?? [],
              };
        });
  const sourceBlocked = outcome.results.some((item) => item.reason === "source_state_not_accepted");
  const invalidPreview =
    args.preview && outcome.results.some((item) => item.reason === "candidate_invalid");
  const review =
    recovery === undefined && (sourceBlocked || invalidPreview)
      ? yield* Effect.gen(function* () {
          const base = yield* makeExactPublishRecovery(
            { ...args, acceptWarnings: false },
            args.selectors,
          );
          const cmd = renderCommandInvocation({
            ...base,
            arguments: [
              ...base.arguments,
              ...args.owners.map((owner) => recoveryOption("--owner", publicRecoveryValue(owner))),
              ...args.excludes.map((exclude) =>
                recoveryOption("--exclude", publicRecoveryValue(exclude)),
              ),
              ...(base.command.length === 1
                ? args.types.map((type) => recoveryOption("--type", publicRecoveryValue(type)))
                : []),
              recoverySwitch("--include-dependencies", args.includeDependencies),
              ...(yield* explicitGlobalArguments),
              recoverySwitch("--preview", true),
            ],
          });
          const description = sourceBlocked
            ? "Inspect git status --short in the source repository. Commit only intended changes, then preview again."
            : "Fix the invalid extension, then preview again.";
          return [{ description, ...(cmd === undefined ? {} : { cmd }) }];
        })
      : [];
  const verdict = dispositionVerdict(outcome.disposition);
  // A reported failure ends with its exit code rather than a problem report,
  // so the recoveries its failure carries travel with the result.
  const suggestions = yield* suggestionsForCurrentWorkspace(
    operationNextActions(
      {
        suggestions: outcome.suggestions,
        failures:
          outcome.disposition._tag === "Failed"
            ? [failureToAppError(outcome.disposition.failure)]
            : [],
      },
      review,
    ),
  );
  const { exitCode } = yield* emitPublishResult(
    normalizePublishResult({
      mode: outcome.mode,
      ...(outcome.preconditions === undefined ? {} : { preconditions: outcome.preconditions }),
      ...(outcome.riskConditions === undefined ? {} : { riskConditions: outcome.riskConditions }),
      selection: outcome.selection,
      publicationSet: outcome.publicationSet,
      results: outcome.results,
      ...(outcome.failure === undefined ? {} : { failure: outcome.failure }),
      ...(outcome.interruption === undefined ? {} : { interruption: outcome.interruption }),
      ...(recovery === undefined ? {} : { recovery }),
    }),
    {
      verdict,
      elapsedMs: Duration.toMillis(
        Duration.nanos((yield* Clock.monotonicTimeNanos) - startedAtNanos),
      ),
      suggestions,
      ...(outcome.disposition._tag === "Failed"
        ? { originalFailure: outcome.disposition.failure }
        : {}),
    },
  );
  if (outcome.disposition._tag === "Interrupted") {
    yield* recordCommandCompletion(exitCode);
    return yield* Effect.interrupt;
  }
  // The rendered outcome already carries the verdict and recoveries.
  return processOutcome(exitCode);
});

/**
 * Publish's view renders its preview from the publication set, which carries
 * what the execution plan cannot — skipped extensions, visibility, and source
 * state — so the plan is not printed a second time as its own result. Apply
 * retains the interaction port's risk-driven review policy.
 */
const withPublishPreviewOwnedByView = Effect.updateService(
  ResolvePlanInteraction,
  (interaction): ResolvePlanInteractionService => ({
    ...interaction,
    presentPlan: (plan) => (plan.mode === "preview" ? Effect.void : interaction.presentPlan(plan)),
  }),
);

export const handleRootPublish = Effect.fn("Publish.handle")(
  function* (args: RootPublishHandlerArgs) {
    const startedAtNanos = yield* Clock.monotonicTimeNanos;
    const unattended = !(yield* canPrompt(yield* Output));
    return yield* withLiveOperation(
      {
        name: "Publish extensions",
        mode: args.preview ? "preview" : "apply",
        productActivity: { activity: "publish", activationEligible: false },
      },
      // An external termination must reach the run and still leave a reported
      // outcome behind: the feature settles the interruption into a publish
      // outcome, so reporting it stays inside the mask while selection,
      // confirmation, and the plan itself remain interruptible.
      Effect.uninterruptibleMask((restore) =>
        Effect.gen(function* () {
          const preparation = yield* restore(
            PublishExtensions.prepare(publishRequest(args, unattended)),
          );
          if (preparation._tag === "Settled") {
            return yield* reportPublishOutcome(args, preparation.outcome, startedAtNanos);
          }
          const { execution } = yield* restore(
            Effect.flatMap(
              makeExactPublishRecovery(args, preparation.candidate.candidateFqns),
              (recovery) =>
                makePlanInvocation(
                  { preview: args.preview },
                  recovery,
                  args.acceptWarnings ? ["accept-warnings"] : [],
                ),
            ),
          );
          // The feature settles an interruption into an outcome behind its own
          // interruptibility control, so this call is not restored: what it
          // returns must reach the report.
          const outcome = yield* PublishExtensions.previewOrApply(
            preparation.candidate,
            execution,
          ).pipe(withPublishPreviewOwnedByView);
          return yield* reportPublishOutcome(args, outcome, startedAtNanos);
        }),
      ),
    );
  },
  Effect.mapError((failure) =>
    failure instanceof AppError || failure instanceof OutputWriteFailed
      ? failure
      : failureToAppError(failure),
  ),
);

const publishConfig = {
  from: Flag.String("path").pipe(
    Param.withDescription("Publish this existing directory without converting it"),
    Flag.optional,
  ),
  extensionVersion: Flag.String("extension-version").pipe(
    Param.withDescription("Exact publisher-envelope version; only with --path"),
    Flag.optional,
  ),
  fileInclude: Flag.String("include-path").pipe(
    Param.withDescription(
      "Include a source-relative Git-style path pattern in order; only with --path",
    ),
    Flag.atLeast(0),
  ),
  fileExclude: Flag.String("exclude-path").pipe(
    Param.withDescription(
      "Exclude a source-relative Git-style path pattern in order; only with --path",
    ),
    Flag.atLeast(0),
  ),
  selectors: Argument.String("extension").pipe(
    Param.withDescription(
      "FQN, <plural-type>/<name>, or a glob of either; omit for all workspace-authored",
    ),
    Argument.atLeast(0),
  ),
  owner: ownerHandleFlag.pipe(
    Param.withDescription("Restrict to extensions of this owner handle"),
    Flag.atLeast(0),
  ),
  type: Flag.Literals("type", selectableTypes).pipe(
    Param.withDescription("Restrict to this extension type"),
    Flag.atLeast(0),
  ),
  exclude: Flag.String("exclude").pipe(
    Param.withDescription("Exclude a matching FQN, <plural-type>/<name>, or glob"),
    Flag.atLeast(0),
  ),
  registry: registryFlag,
  backfill: backfillFlag,
  acceptWarnings: acceptWarningsFlag,
  visibility: Flag.Literals("visibility", ["public", "private"] as const).pipe(
    Param.withDescription("Initial visibility for every new extension in the selection"),
    Flag.optional,
  ),
  preview: previewCapabilityFlag(),
  includeDependencies: Flag.Boolean("include-dependencies").pipe(
    Param.withDescription("Include workspace-sourced dependencies of selected packs"),
    Param.withDefault(false),
  ),
} as const;

export const publishCommand = Command.make("publish", publishConfig, (parsed) =>
  Effect.gen(function* () {
    const executionDirectory = yield* ExecutionDirectory;
    const path = yield* Path.Path;
    return yield* handleRootPublish({
      ...(Option.isNone(parsed.from)
        ? {}
        : { from: path.resolve(executionDirectory.path, parsed.from.value) }),
      ...(Option.isNone(parsed.extensionVersion)
        ? {}
        : { extensionVersion: parsed.extensionVersion.value }),
      ...(parsed.fileInclude.length === 0 ? {} : { fileInclude: [...parsed.fileInclude] }),
      ...(parsed.fileExclude.length === 0 ? {} : { fileExclude: [...parsed.fileExclude] }),
      selectors: [...parsed.selectors],
      owners: [...parsed.owner],
      types: [...parsed.type],
      excludes: [...parsed.exclude],
      registry: parsed.registry,
      backfill: parsed.backfill,
      acceptWarnings: parsed.acceptWarnings,
      preview: parsed.preview,
      scope: "project",
      visibility: parsed.visibility,
      includeDependencies: parsed.includeDependencies,
    }).pipe(
      withWorkspace({
        scope: "project",
        allowUninitialized: Option.isSome(parsed.from) || Option.isSome(parsed.extensionVersion),
      }),
    );
  }).pipe(withRuntime({ registry: parsed.registry })),
).pipe(
  withArgvTracking(publishConfig),
  withCommandCapabilities(
    previewableCapabilities("registry", { inputs: "explicit-or-documented-defaults" }),
  ),
  Command.annotate(LearnMore, formatLearnMore([["axm help publish", "Read the publish guide"]])),
  Command.withDescription(
    "Publish project-workspace extensions or an existing skill directory to a registry",
  ),
  Command.withShortDescription("Publish project extensions to a registry"),
  Command.withExamples([
    { command: "axm publish", description: "Publish every workspace-sourced extension" },
    {
      command: "axm publish --owner @acme",
      description: "Publish an authored catalog; versions already published are skipped",
    },
    {
      command: "axm publish @acme/skills/code-review",
      description: "Publish one workspace-authored extension explicitly",
    },
  ]),
);
