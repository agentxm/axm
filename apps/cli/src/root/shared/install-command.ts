import { writeNote, Output, conditionDoc, headlineDoc, list, count } from "../../screen/index.js";
/**
 * The command shell every `axm install` route shares.
 *
 * The feature settles the install and resolves it; this module does what a
 * transport does — turn flags into an execution intent, turn typed refusals
 * into the error envelope, print the resolution evidence a `--verbose` run
 * asks for, and render the outcome with the next step a person takes.
 */

import {
  type FailureSuggestedAction,
  InstallSelectionCancelled,
  deriveOperationOutcome,
  operationPresentation,
  type CommandInvocationArgument,
  publicRecoveryValue,
  recoveryPositional,
} from "@agentxm/workspace-kernel/operations";

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { CodingAgentRepository } from "@agentxm/workspace-kernel/projection";
import { WorkspaceLocation, type Settings } from "@agentxm/workspace-kernel/workspace-state";
import { configurationRefused } from "@agentxm/workspace-features/configuration";
import {
  PendingInstall,
  publicInstallSource,
  skillLimitations,
  reviewInstallPlan,
} from "./install-review.js";

import {
  InstallExtensions,
  type InstallExtensionsCandidate,
  type InstallExtensionsRequest,
} from "@agentxm/workspace-features/lifecycle";
import { extensionRefName } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { extensionTypeToPlural } from "@agentxm/extension-model/unstable/extensions";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";

import {
  setCommandSemanticProperties,
  summarizeCommandOutcome,
  type SubjectType,
  recordSkillInstalls,
  type ExpectedCliError,
} from "../../cli-runtime/index.js";
import { Verbosity } from "../../cli-flags/index.js";
import { failureToAppError } from "../../app-error/conversions.js";
import {
  emitNoOpOutcome,
  emitOperationResolution,
  operationResolutionSummary,
  retryCanHelp,
} from "../../operation-output.js";

import {
  makeInstallPlanInvocation,
  withUnrecordedOutputRecovery,
  narrowInstallSelection,
  retrySuggestion,
} from "./confirmation-recovery.js";

import { withOperationLifecycle } from "../../operation-lifecycle.js";
import { withWorkspace } from "../../runtime.js";

import { firstUseWorkspace, type FirstUse } from "./first-use.js";

export interface InstallCommandArgs<R = never> {
  readonly request: InstallExtensionsRequest;
  readonly preview: boolean;
  /** The positional locators that line reproduces. */
  readonly recoveryLocators: ReadonlyArray<string>;
  /** Extra flags that line reproduces, such as `--all` or `--ignore-release-age`. */
  readonly recoveryArguments?: ReadonlyArray<CommandInvocationArgument>;
  readonly suggestions: ReadonlyArray<FailureSuggestedAction>;
  /**
   * What to say when the request matched nothing to install. A route that
   * leaves this out reports the empty operation itself instead.
   */
  readonly noOpMessage?: string;
  /**
   * Present when the scope has no settings and establishing it asks something.
   * The command then selects in the uninitialized scope, establishes the
   * workspace, and plans and applies in it.
   */
  readonly firstInstall?: FirstInstall<R>;
}

/** The first use a first install defers until its selection is made. */
export interface FirstInstall<R = never> {
  readonly scope: WorkspaceScope;
  readonly establish: Effect.Effect<FirstUse, ExpectedCliError, R>;
}

/** Print the resolution evidence and compatible packages a settling collected. */
const showDiagnostics = (candidate: InstallExtensionsCandidate) =>
  Effect.gen(function* () {
    const screen = yield* Output;
    if (candidate.diagnostics.companionPackages.length > 0) {
      yield* writeNote(screen, [
        conditionDoc({
          tone: "info",
          title: "Compatible packages",
          body: candidate.diagnostics.companionPackages,
        }),
      ]);
    }
    const verbosity = yield* Effect.serviceOption(Verbosity);
    const verbose = Option.match(verbosity, {
      onNone: () => false,
      onSome: (value) => value.isAtLeast("verbose"),
    });
    if (!verbose) return;
    for (const line of candidate.diagnostics.resolutionLines) {
      yield* writeNote(screen, headlineDoc("info", line));
    }
  });

/**
 * A person who backs out of choosing what to install has not failed: the
 * cancellation reaches the runtime as itself, which settles it as a clean
 * exit, and every other failure becomes the error envelope.
 */
const settlingFailure = (failure: unknown) =>
  failure instanceof InstallSelectionCancelled ? failure : failureToAppError(failure);

/** Plan a settled selection and carry it through to its reported outcome. */
const complete = <R, E, PrepareR>(
  args: InstallCommandArgs<R>,
  prepare: Effect.Effect<InstallExtensionsCandidate, E, PrepareR>,
) =>
  Effect.gen(function* () {
    const { execution, recovery } = yield* makeInstallPlanInvocation(
      { preview: args.preview },
      args.recoveryLocators,
      args.recoveryArguments ?? [],
    );
    const candidate = yield* prepare.pipe(
      Effect.mapError(settlingFailure),
      withUnrecordedOutputRecovery(recovery),
    );
    yield* showDiagnostics(candidate);
    const screen = yield* Output;
    if (!args.preview && !args.firstInstall && !screen.quiet && !screen.machine) {
      const limitations = skillLimitations(candidate.execution.plan);
      if (limitations.length > 0) yield* writeNote(screen, limitations);
    }

    const noOpMessage = args.noOpMessage;
    const { resolution, installedSkills, instructionFilesPending } =
      yield* InstallExtensions.previewOrApply(candidate, execution, {
        instructionStatus: !args.preview,
      }).pipe(Effect.mapError(failureToAppError));

    yield* recordSkillInstalls(installedSkills);

    // A locator install can settle several types at once; only a single-type
    // outcome names its subject.
    const subjectType: SubjectType =
      candidate.types.length === 1 ? (candidate.types[0] ?? "mixed") : "mixed";
    yield* setCommandSemanticProperties(
      summarizeCommandOutcome(
        operationResolutionSummary(resolution, {
          subjectType,
          sourceKind: args.request.subject.kind === "source" ? "registry" : "workspace",
        }),
      ),
    );

    const outcome = deriveOperationOutcome(resolution);
    if (noOpMessage !== undefined && outcome === "no-op" && resolution.units.length === 0) {
      yield* emitNoOpOutcome({ planName: resolution.name, message: noOpMessage });
      return outcome;
    }

    // An applied install whose extensions wait on instruction files nobody set
    // up says what settles them rather than look finished.
    const skillInstall = subjectType === "skill" && outcome === "applied";
    const limited = resolution.units.some((unit) =>
      (unit.agentOutcomes ?? unit.artifact?.agentOutcomes ?? []).some(
        (agent) => agent.outcome === "unsupported",
      ),
    );
    const onlySkill = installedSkills.length === 1 ? installedSkills[0] : undefined;
    const suggestions: ReadonlyArray<FailureSuggestedAction> = instructionFilesPending
      ? [
          {
            description:
              "Instruction files are not set up. Complete instruction settings so agents can use installed Rules and Knowledge.",
            invocation: { command: ["init"], arguments: [] },
          },
          ...args.suggestions,
        ]
      : skillInstall
        ? [
            limited
              ? {
                  description: "Review configured agents",
                  invocation: { command: ["agents", "list"], arguments: [] },
                }
              : onlySkill
                ? {
                    description: "Inspect this skill",
                    invocation: {
                      command: ["skills", "show"],
                      arguments: [
                        recoveryPositional(publicRecoveryValue(onlySkill.ref.skill.name)),
                      ],
                    },
                  }
                : {
                    description: "Inspect installed skills",
                    invocation: { command: ["skills", "list"], arguments: [] },
                  },
          ]
        : args.suggestions;

    yield* emitOperationResolution(resolution, {
      recovery,
      // An install that did not finish is repeated through the invocation the
      // person typed, narrowed to the extensions still waiting where the
      // source selection can name them; settled units converge as no-ops.
      suggestions: ({ unsettled }) =>
        unsettled.length === 0 || !retryCanHelp(unsettled)
          ? suggestions
          : [
              retrySuggestion(
                unsettled.length === 1
                  ? "Try the extension that did not install again"
                  : "Try the extensions that did not install again",
                args.request.subject.kind === "source"
                  ? narrowInstallSelection(recovery, unsettled)
                  : recovery,
              ),
              ...suggestions,
            ],
    });
    return outcome;
  });

/**
 * Selection comes first, so what a first install asks to establish its
 * workspace follows what the person chose and a source that offers nothing
 * never asks it.
 */
const body = <R>(args: InstallCommandArgs<R>) =>
  Effect.gen(function* () {
    const firstInstall = args.firstInstall;
    if (firstInstall === undefined) {
      yield* complete(args, InstallExtensions.prepare(args.request));
      return;
    }
    const selected = yield* InstallExtensions.select(args.request).pipe(
      Effect.mapError(settlingFailure),
    );
    const screen = yield* Output;
    const refs =
      selected.kind === "bundled"
        ? []
        : (selected.kind === "typed" ? [selected.settled] : selected.settled).flatMap((part) => {
            const chosen =
              "selectedRefs" in part ? part.selectedRefs : part.settled.refs.map(({ ref }) => ref);
            return chosen.map((ref) => ({ type: ref.type, name: extensionRefName(ref) }));
          });
    const skills =
      selected.kind === "bundled" ||
      (refs.length > 0 && refs.every(({ type }) => type === "skill"));
    const labels =
      selected.kind === "bundled"
        ? ["@agentxm/skills/axm"]
        : refs.map(({ type, name }) => (skills ? name : `${extensionTypeToPlural[type]}/${name}`));
    const scope = firstInstall.scope;
    const subject =
      labels.length === 1 ? list(labels) : count(labels.length, skills ? "skill" : "extension");

    // Resolve the same scoped adapters as installation, including directory overrides.
    const location = yield* WorkspaceLocation;
    const compatible = skills
      ? yield* Effect.filter(yield* CodingAgentRepository.all, (agent) =>
          agent.resolveEffectiveSkillsDir({ workspaceRoot: location.baseDir, scope }).pipe(
            Effect.map((result) => result._tag === "supported"),
            Effect.mapError(settlingFailure),
          ),
        )
      : undefined;
    const skillAgents = compatible && new Set(compatible.map((agent) => agent.id));

    // Plan against the proposed settings before setup writes. After approval we
    // plan afresh against the actual workspace, including any intervening changes.
    const proposed = (settings: Settings) =>
      InstallExtensions.plan(args.request, selected).pipe(
        Effect.mapError(settlingFailure),
        withWorkspace({
          scope,
          allowUninitialized: true,
          initialSettings: settings,
        }),
      );
    const context = yield* Effect.context<Effect.Services<ReturnType<typeof proposed>>>();
    const firstUse = yield* firstInstall.establish.pipe(
      Effect.provideService(PendingInstall, {
        scope,
        subject,
        skillAgents,
        preview: (settings) =>
          proposed(settings).pipe(
            Effect.provideContext(context),
            Effect.mapError((cause) =>
              configurationRefused({
                category: "validation",
                detail: failureToAppError(cause).detail,
                cause,
              }),
            ),
            Effect.flatMap(({ execution }) =>
              reviewInstallPlan(execution.plan, {
                labels,
                skills,
                agents: settings.agents ?? [],
                source:
                  selected.kind === "bundled"
                    ? "Bundled AXM skill"
                    : publicInstallSource(selected.source),
              }),
            ),
          ),
      }),
    );
    const install = complete(args, InstallExtensions.plan(args.request, selected)).pipe(
      withWorkspace(firstUseWorkspace(firstInstall.scope, firstUse)),
    );
    const retainedSetup =
      firstUse._tag === "SetUp"
        ? writeNote(screen, headlineDoc("info", "Workspace setup remains in place."))
        : Effect.void;
    const outcome = yield* install.pipe(Effect.tapError(() => retainedSetup));
    if (outcome !== "applied" && outcome !== "no-op") yield* retainedSetup;
  });

/** Run one install route end to end. */
export const runInstallCommand = <R = never>(args: InstallCommandArgs<R>) =>
  withOperationLifecycle(
    {
      mode: args.preview ? "preview" : "apply",
      planName: args.request.planName,
      productActivity: { activity: "install", activationEligible: true },
      presentation: operationPresentation(
        { imperative: "install", past: "Installed", gerund: "Installing" },
        Option.getOrUndefined(args.request.type),
      ),
    },
    body(args),
  );
