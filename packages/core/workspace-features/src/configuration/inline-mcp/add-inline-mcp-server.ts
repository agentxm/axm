import { workspaceSubjectNoun } from "@agentxm/extension-model/unstable/extensions";
import type { PlanSources } from "@agentxm/workspace-kernel/planning";
/**
 * Inline MCP connections: an MCP connection this workspace defines in its own
 * settings rather than acquiring as a package.
 *
 * An inline entry is authored, not resolved: the workspace is the authority
 * for what it says, so adding one records the definition and projects it to
 * every configured agent, and never records an accepted resolution. Repeating
 * an add that already matches the recorded entry changes nothing.
 *
 * @experimental This API is unstable and may change without notice.
 */

import {
  publicRecoveryValue,
  recoveryPositional,
  OperationJournal,
  ResolvePlanInteraction,
  type JobStepArtifact,
  type JobStepResult,
  type OperationResult,
  type Plan,
  type PlanExecution,
  type PlannedJobStep,
  type OperationRefused,
} from "@agentxm/workspace-kernel/operations";

import * as Effect from "effect/Effect";
import * as Equal from "effect/Equal";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { agentConfigTargets } from "@agentxm/extension-kinds/mcp-connections";
import { currentMcpOutput } from "@agentxm/workspace-kernel/projection";
import { combineNativeLocationOutcomes } from "@agentxm/workspace-kernel/locations";

import {
  NativeWriteAuthority,
  syncInlineMcpServerToAgents,
  validateInlineMcpServerTargets,
  type McpServerSyncOutcome,
  type McpConnection,
  type McpAuth,
} from "@agentxm/workspace-kernel/agent-adapters";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";

import {
  describeMcpConnection,
  prepareExecutionCandidate,
  resolveExecutionCandidate,
  type ExecutionCandidate,
  type PlanResolutionFailure,
} from "@agentxm/workspace-kernel/planning";
import {
  type WorkspaceOperations,
  prepareWorkspaceRead,
  AgentOutputStatusProvider,
  LockfileReader,
  SettingsReader,
  DesiredStateReader,
  SettingsWriter,
  WorkspaceLocation,
  WorkspaceRecords,
  settingsDisplayPath,
  type WorkspaceStateReadFailure,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  FootprintRecorder,
  type WorkspaceTransactionScope,
} from "@agentxm/workspace-kernel/settlement";

import { workspaceChangeFailedToStepFailure, configurationRefused } from "../errors.js";
import { kernelFailureToStepFailure } from "@agentxm/workspace-kernel/reconciliation";

import {
  makeInlineMcpDefinition,
  matchesInlineMcpEntry,
  type InlineMcpDefinitionInput,
} from "./definition.js";

const plural = (count: number, singular: string): string =>
  `${String(count)} ${singular}${count === 1 ? "" : "s"}`;

export interface AddInlineMcpServerRequest extends InlineMcpDefinitionInput {
  readonly name: string;
}

/** The inline definition a request settles into, before it is planned. */
interface InlineMcpServerAddition {
  readonly name: string;
  readonly definition: McpConnection;
  readonly auth?: McpAuth;
  /** Whether the settings file already carries an entry under this name. */
  readonly replacesExistingEntry: boolean;
  readonly scope: WorkspaceScope;
}

/**
 * A settled inline add and the execution candidate it plans.
 *
 * @public Inferred types in this package name it in emitted declarations.
 */
export interface AddInlineMcpServerCandidate {
  readonly _tag: "AddInlineMcpServer";
  readonly name: string;
  readonly execution: ExecutionCandidate<AddInlineMcpServerRequirements>;
  /**
   * Whether the native MCP configurations the plan was prepared against still
   * accept the same writes. The settings and lockfile fingerprint does not
   * cover them, so the apply re-reads them before it writes.
   */
  readonly nativeTargetsCurrent: Effect.Effect<boolean, never, AddInlineMcpServerRequirements>;
}

/**
 * The recorded entry already says exactly what the request asked for.
 *
 * @public Inferred types in this package name it in emitted declarations.
 */
export interface InlineMcpServerUnchanged {
  readonly _tag: "Unchanged";
  readonly name: string;
  readonly message: string;
}

/**
 * Settle an inline add: exactly one transport, validated inputs, and a
 * definition the workspace can record. A request whose recorded entry already
 * matches is reported as unchanged.
 */
const prepareAddInlineMcpServer = (
  request: AddInlineMcpServerRequest,
): Effect.Effect<
  AddInlineMcpServerCandidate | InlineMcpServerUnchanged,
  OperationRefused | WorkspaceStateReadFailure | Effect.Error<ReturnType<typeof planAddition>>,
  SettingsReader | WorkspaceLocation | Effect.Services<ReturnType<typeof planAddition>>
> =>
  Effect.gen(function* () {
    if (
      request.connection === undefined &&
      request.command === undefined &&
      request.url === undefined
    ) {
      return yield* configurationRefused({
        category: "usage",
        detail: `mcps add only configures inline MCP connections. Use axm mcps install ${request.name} for extension or source locators.`,
        suggestions: [
          {
            description: "Install the MCP extension",
            invocation: {
              command: ["mcps", "install"],
              arguments: [recoveryPositional(publicRecoveryValue(request.name))],
            },
          },
        ],
      });
    }
    if (
      [request.command, request.url, request.connection].filter((value) => value !== undefined)
        .length !== 1
    ) {
      return yield* configurationRefused({
        category: "usage",
        detail: "Use exactly one of --command or --url.",
      });
    }

    const settings = yield* SettingsReader;
    const location = yield* WorkspaceLocation;
    const definition = yield* Effect.fromResult(makeInlineMcpDefinition(request));
    const configured = yield* settings.entries("mcp-server");
    const existing = configured[request.name];
    if (
      matchesInlineMcpEntry({
        existing,
        definition,
        ...(request.auth === undefined ? {} : { auth: request.auth }),
      })
    ) {
      return {
        _tag: "Unchanged",
        name: request.name,
        message: `MCP connection ${request.name} is already configured`,
      } satisfies InlineMcpServerUnchanged;
    }

    return yield* planAddition({
      name: request.name,
      definition,
      ...(request.auth === undefined ? {} : { auth: request.auth }),
      replacesExistingEntry: existing !== undefined,
      scope: location.scope,
    });
  }).pipe(prepareWorkspaceRead("observations"));

const configArtifact = (
  scope: WorkspaceScope,
  change: JobStepArtifact["change"],
): JobStepArtifact => ({
  path: settingsDisplayPath(scope),
  scope,
  change,
  targets: [{ path: settingsDisplayPath(scope), change }],
});

/** The settings change and the projections it actually produced form one result. */
const additionResult = (
  candidate: InlineMcpServerAddition,
  artifact: JobStepArtifact,
  agentIds: ReadonlyArray<string>,
  outcomes: ReadonlyArray<McpServerSyncOutcome>,
): JobStepResult => {
  const warningDetails = outcomes.flatMap((outcome, index) => {
    const agentId = agentIds[index] ?? "unknown";
    return outcome._tag === "success"
      ? (outcome.warnings ?? []).map((warning) => `${agentId}: ${warning}`)
      : [`${agentId}: ${outcome.reason}`];
  });
  const projections = outcomes.flatMap((outcome, index) => {
    const agentId = agentIds[index];
    return outcome._tag === "success" && agentId !== undefined
      ? [{ agentId, targets: outcome.targets ?? [] }]
      : [];
  });
  return {
    result: "success",
    message:
      warningDetails.length === 0
        ? `Synced ${candidate.name} to ${plural(projections.length, "agent")}`
        : `Synced ${candidate.name} to ${plural(projections.length, "agent")} with ${plural(warningDetails.length, "warning")}`,
    ...(warningDetails.length > 0 ? { warnings: warningDetails } : {}),
    artifact: {
      ...artifact,
      targets: [...(artifact.targets ?? []), ...agentConfigTargets(projections)],
      nativeLocations: combineNativeLocationOutcomes(
        projections.flatMap(({ targets }) =>
          targets.flatMap((target) =>
            target.nativeLocation === undefined ? [] : [target.nativeLocation],
          ),
        ),
      ),
      agentOutputStatuses: projections.map(({ agentId }) =>
        currentMcpOutput(candidate.name, agentId, candidate.auth),
      ),
    },
  };
};

/** Every service an inline MCP change and its plan resolution need. */
type AddInlineMcpServerRequirements =
  | DesiredStateReader
  | AgentOutputStatusProvider
  | FileSystem.FileSystem
  | FootprintRecorder
  | NativeWriteAuthority
  | OperationJournal
  | Path.Path
  | ResolvePlanInteraction
  | LockfileReader
  | SettingsReader
  | WorkspaceLocation
  | SettingsWriter
  | WorkspaceRecords
  | WorkspaceOperations
  | WorkspaceTransactionScope;

/** Plan a settled inline add: record the entry, then project it. */
const planAddition = (candidate: InlineMcpServerAddition) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const settings = yield* SettingsReader;
    const agentIds = yield* settings.configuredAgents;
    const nativeArgs = {
      nativeDirectoryInputs: location.nativeDirectoryInputs,
      nativeInsertionEligible: !candidate.replacesExistingEntry,
      workspaceRoot: location.baseDir,
      serverName: candidate.name,
      scope: location.scope,
      entry: {
        kind: "inline" as const,
        connection: candidate.definition,
        ...(candidate.auth === undefined ? {} : { auth: candidate.auth }),
        enabled: true,
      },
    };
    const artifact = configArtifact(
      candidate.scope,
      candidate.replacesExistingEntry ? "updated" : "created",
    );
    const inspect = validateInlineMcpServerTargets(agentIds, nativeArgs);
    const preflight = yield* Effect.result(inspect);
    const steps: ReadonlyArray<PlannedJobStep<AddInlineMcpServerRequirements>> =
      preflight._tag === "Failure"
        ? [
            {
              readiness: "error",
              label: `Configure ${candidate.name}`,
              errorMessage: kernelFailureToStepFailure(preflight.failure).detail,
            },
          ]
        : [
            {
              readiness: "ready",
              label: `mcps/${candidate.name}`,
              materialPaths: preflight.success.writes.map((write) => write.path),
              artifact,
              run: Effect.gen(function* () {
                const writer = yield* SettingsWriter;
                yield* writer
                  .setEntry("mcp-server", candidate.name, nativeArgs.entry)
                  .pipe(Effect.mapError(workspaceChangeFailedToStepFailure));
                const outcomes = yield* syncInlineMcpServerToAgents(agentIds, nativeArgs).pipe(
                  Effect.mapError(kernelFailureToStepFailure),
                );
                return additionResult(candidate, artifact, agentIds, outcomes);
              }),
            },
          ];
    const review = describeMcpConnection(candidate.definition, candidate.auth);
    const clients =
      preflight._tag === "Success"
        ? [...new Set(preflight.success.writes.flatMap((write) => write.agentIds))]
        : undefined;
    const plan: Plan<AddInlineMcpServerRequirements> = {
      _tag: "Plan",
      name: "Add MCP connection",
      description: Option.some(
        [
          `Configure ${candidate.name} and sync agent MCP configs`,
          ...review.details,
          ...(clients === undefined ? [] : [`Clients: ${clients.join(", ") || "none"}`]),
          ...(review.references.length === 0
            ? []
            : [`Inputs: ${[...new Set(review.references)].join(", ")}`]),
        ].join("\n"),
      ),
      presentation: {
        verb: { imperative: "configure", past: "Configured", gerund: "Configuring" },
        subject: workspaceSubjectNoun("mcp-server"),
      },
      jobs: [{ concurrency: 1, steps }],
    };
    return {
      _tag: "AddInlineMcpServer",
      name: candidate.name,
      execution: yield* prepareExecutionCandidate(plan),
      nativeTargetsCurrent:
        preflight._tag === "Failure"
          ? Effect.succeed(true)
          : inspect.pipe(
              Effect.map((current) => Equal.equals(current, preflight.success)),
              Effect.orElseSucceed(() => false),
            ),
    } satisfies AddInlineMcpServerCandidate;
  });

/** Preview or apply the inline add a request settled and planned. */
const previewOrApplyAddInlineMcpServer = (
  candidate: AddInlineMcpServerCandidate,
  execution: PlanExecution,
): Effect.Effect<
  OperationResult<void>,
  PlanResolutionFailure,
  AddInlineMcpServerRequirements | PlanSources
> =>
  resolveExecutionCandidate(candidate.execution, execution, {
    additionalFreshness: () => candidate.nativeTargetsCurrent,
  });

/**
 * Plan an inline MCP connection in settings and its native projections. Invalid transport
 * inputs fail validation. Apply checks the native destinations again before writing.
 */
export const AddInlineMcpServer = {
  prepare: prepareAddInlineMcpServer,
  previewOrApply: previewOrApplyAddInlineMcpServer,
} as const;
