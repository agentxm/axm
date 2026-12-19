import { workspaceSubjectNoun } from "@agentxm/extension-model/unstable/extensions";
import type { PlanSources } from "@agentxm/workspace-kernel/planning";
/**
 * Adopting the MCP connections a workspace already had.
 *
 * People arrive with MCP connections configured directly in their coding agents.
 * Adoption records each one the workspace can represent losslessly as an inline
 * settings entry and marks the native entry as AXM-managed, so the next
 * reconciliation recognises it instead of treating it as someone else's file.
 * A server whose definitions disagree across agents is a conflict, not a
 * choice AXM makes on the person's behalf.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Equal from "effect/Equal";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { NativeWriteAuthority } from "@agentxm/workspace-kernel/agent-adapters";
import { type NativeLocationOutcome } from "@agentxm/workspace-kernel/locations";

import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import {
  OperationJournal,
  ResolvePlanInteraction,
  type JobStepArtifact,
  type JobStepResult,
  type OperationResult,
  type Plan,
  type PlanExecution,
  type PlannedJobStep,
} from "@agentxm/workspace-kernel/operations";
import {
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
} from "@agentxm/workspace-kernel/workspace-state";
import {
  FootprintRecorder,
  type WorkspaceTransactionScope,
} from "@agentxm/workspace-kernel/settlement";

import { workspaceChangeFailedToStepFailure } from "../errors.js";
import {
  applyMcpAdoption,
  collectMcpNativeSources,
  prepareMcpAdoptionTargets,
  validateMcpAdoptionTargets,
} from "./apply.js";
import { preflightMcpAdoptions, type McpAdoptionPreflight } from "./preflight.js";

const plural = (count: number, singular: string): string =>
  `${String(count)} ${singular}${count === 1 ? "" : "s"}`;

/** @public Inferred types in this package name it in emitted declarations. */
export interface AdoptMcpServersCandidate {
  readonly _tag: "AdoptMcpServers";
  /** Every unmanaged server the workspace found, classified. */
  readonly preflight: McpAdoptionPreflight;
  readonly scope: WorkspaceScope;
  readonly nativeLocations: ReadonlyArray<NativeLocationOutcome>;
  readonly execution: ExecutionCandidate<AdoptMcpServersRequirements>;
}

/**
 * Read the configured agents' native MCP sources and classify the selected
 * servers. The caller runs it inside its own workspace read view.
 */
const classifyNativeMcpServers = (names: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    const settings = yield* SettingsReader;
    const location = yield* WorkspaceLocation;
    const now = yield* DateTime.now;
    const configured = yield* settings.entries("mcp-server");
    const discovery = yield* collectMcpNativeSources(location, settings);
    const normalized = preflightMcpAdoptions({
      configuredNames: new Set(Object.keys(configured)),
      now,
      sources: discovery.sources.map((source) => ({
        ...source,
        servers:
          names.length === 0
            ? source.servers
            : Object.fromEntries(
                Object.entries(source.servers).filter(([name]) => names.includes(name)),
              ),
      })),
    });
    const missing = names.filter(
      (name) => !discovery.sources.some((source) => Object.hasOwn(source.servers, name)),
    );
    const preflight: McpAdoptionPreflight = {
      ...normalized,
      conflicts: [
        ...normalized.conflicts,
        ...discovery.skipped.filter(
          (finding) => names.length === 0 || names.includes(finding.name),
        ),
        ...missing.map((name) => ({
          name,
          reason: "Requested native MCP name was not discovered",
        })),
      ],
    };
    return {
      location,
      candidates: normalized.candidates,
      preflight,
      discoveredTexts: discovery.texts,
    };
  });

/** @public Inferred types in this package name it in emitted declarations. */
export interface McpAdoptionDiscovery {
  readonly _tag: "McpAdoptionDiscovery";
  /** Every unmanaged server the workspace found among the selected names, classified. */
  readonly preflight: McpAdoptionPreflight;
}

/**
 * Discover and classify the selected unmanaged MCP connections, and check that
 * every configured reader accepts each one as an inline entry, as adoption
 * preparation does. The result carries no adoption targets, so it can inform
 * a conversion but never an adoption.
 */
const discoverAdoptMcpServers = (names: ReadonlyArray<string> = []) =>
  Effect.gen(function* () {
    const { candidates, preflight, discoveredTexts } = yield* classifyNativeMcpServers(names);
    if (preflight.conflicts.length === 0)
      yield* validateMcpAdoptionTargets(candidates, discoveredTexts);
    return { _tag: "McpAdoptionDiscovery", preflight } satisfies McpAdoptionDiscovery;
  }).pipe(prepareWorkspaceRead("observations"));

const importArtifact = (
  candidate: Pick<AdoptMcpServersCandidate, "preflight" | "scope" | "nativeLocations">,
  baseDir: string,
  path: Path.Path,
): JobStepArtifact => {
  const adoptions = candidate.preflight.candidates.flatMap((entry) => entry.adoptions);
  const files = [
    ...new Set([
      ...adoptions.map((adoption) => adoption.filePath),
      ...candidate.nativeLocations.map((location) => location.address.path),
    ]),
  ].sort();
  return {
    path: settingsDisplayPath(candidate.scope),
    scope: candidate.scope,
    change: "updated",
    nativeLocations: candidate.nativeLocations,
    fileCount: 1 + files.length,
    targets: [
      { path: settingsDisplayPath(candidate.scope), change: "updated" },
      ...files.map((filePath) => ({
        path: path.relative(baseDir, filePath),
        change: "updated" as const,
      })),
    ],
  };
};

/** Every service an inline adoption and its plan resolution need. */
type AdoptMcpServersRequirements =
  | DesiredStateReader
  | AgentOutputStatusProvider
  | FileSystem.FileSystem
  | NativeWriteAuthority
  | FootprintRecorder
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

/** Discover the unmanaged servers and seal the plan against the same native declarations. */
const prepareAdoptMcpServers = (names: ReadonlyArray<string> = []) =>
  Effect.gen(function* () {
    const { location, candidates, preflight, discoveredTexts } =
      yield* classifyNativeMcpServers(names);
    const path = yield* Path.Path;
    const candidate = {
      _tag: "AdoptMcpServers" as const,
      preflight,
      scope: location.scope,
      nativeLocations:
        preflight.conflicts.length > 0
          ? []
          : yield* prepareMcpAdoptionTargets(candidates, {
              discoveredInThisReadPhase: discoveredTexts,
            }),
    };
    const artifact = importArtifact(candidate, location.baseDir, path);
    const conflictSteps = candidate.preflight.conflicts.map(
      (conflict): PlannedJobStep<AdoptMcpServersRequirements> => ({
        label: conflict.name,
        readiness: "error",
        errorMessage: conflict.reason,
      }),
    );
    const importSteps: ReadonlyArray<PlannedJobStep<AdoptMcpServersRequirements>> =
      candidate.preflight.candidates.length === 0 || candidate.preflight.conflicts.length > 0
        ? []
        : [
            {
              label: `Adopt ${plural(candidate.preflight.candidates.length, "MCP connection")}`,
              readiness: "ready",
              message: `Candidates: ${candidate.preflight.candidates.map((entry) => entry.name).join(", ")}`,
              artifact,
              run: applyMcpAdoption(candidate.preflight.candidates, candidate.nativeLocations).pipe(
                Effect.mapError(workspaceChangeFailedToStepFailure),
                Effect.map(
                  (nativeLocations) =>
                    ({
                      result: "success",
                      message: `Adopted ${plural(candidate.preflight.candidates.length, "MCP connection")}`,
                      artifact: { ...artifact, nativeLocations },
                    }) satisfies JobStepResult,
                ),
              ),
            },
          ];
    const plan: Plan<AdoptMcpServersRequirements> = {
      _tag: "Plan",
      name: "Adopt MCP connections",
      description: Option.some(
        `Adopt ${plural(candidate.preflight.candidates.length, "unmanaged MCP connection")}`,
      ),
      presentation: {
        verb: { imperative: "adopt", past: "Adopted", gerund: "Adopting" },
        subject: {
          ...workspaceSubjectNoun("mcp-server"),
          ...(importSteps.length === 0 ? {} : { batchSize: candidate.preflight.candidates.length }),
        },
      },
      jobs: [{ concurrency: 1, steps: [...conflictSteps, ...importSteps] }],
    };
    return {
      ...candidate,
      execution: yield* prepareExecutionCandidate(plan),
    } satisfies AdoptMcpServersCandidate;
  }).pipe(prepareWorkspaceRead("observations"));

/** Resolve the sealed plan. An apply rechecks the selected native declarations under the workspace lock. */
const previewOrApplyAdoptMcpServers = (
  candidate: AdoptMcpServersCandidate,
  execution: PlanExecution,
): Effect.Effect<
  OperationResult<void>,
  PlanResolutionFailure,
  AdoptMcpServersRequirements | PlanSources
> =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    return yield* resolveExecutionCandidate(candidate.execution, execution, {
      additionalFreshnessMaterialPaths: [
        location.settingsPath,
        ...candidate.preflight.candidates.flatMap((entry) =>
          entry.adoptions.map((adoption) => adoption.filePath),
        ),
      ],
      additionalFreshness: () =>
        prepareMcpAdoptionTargets(candidate.preflight.candidates).pipe(
          Effect.map((locations) => Equal.equals(locations, candidate.nativeLocations)),
          Effect.orElseSucceed(() => false),
        ),
    });
  });

/**
 * Discover existing native definitions by name, then prepare the connections to adopt into
 * settings. Conflicting definitions across agents cannot be adopted losslessly.
 *
 * @example
 * ```ts
 * import { AdoptMcpServers } from "@agentxm/workspace-features/configuration"
 * const discovered = AdoptMcpServers.discover(["docs"])
 * const plan = AdoptMcpServers.prepare(["docs"])
 * ```
 */
export const AdoptMcpServers = {
  prepare: prepareAdoptMcpServers,
  discover: discoverAdoptMcpServers,
  previewOrApply: previewOrApplyAdoptMcpServers,
} as const;
