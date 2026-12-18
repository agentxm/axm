import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { type ManifestError } from "@agentxm/extension-content";
import type { SourceHash } from "@agentxm/extension-model/unstable/sources/source-hash";

import type {
  ExtensionFqnParts,
  ExtensionType,
} from "@agentxm/extension-model/unstable/extensions";
import {
  HookManager,
  KnowledgeManager,
  RuleManager,
  SubagentManager,
  NO_MATERIALIZATION_OBSERVATION,
  type ExtensionManagerFailure,
  type ManagerRequirements,
  type MaterializationObservation,
} from "@agentxm/workspace-kernel/materialization";
import type {
  JobStepArtifact,
  JobStepArtifactTarget,
  OperationRefused,
} from "@agentxm/workspace-kernel/operations";
import type {
  InstallArtifactPresentation,
  InstallChange,
} from "@agentxm/workspace-kernel/reconciliation";
import {
  type WorkspaceOperations,
  observePackageContentHash,
  observeWorkspaceExtensionManifest,
  type WorkspaceExtensionManifest,
  WorkspaceLocation,
  prepareWorkspaceRead,
  type PackageContentHashFailed,
} from "@agentxm/workspace-kernel/workspace-state";
import { authoringRefused } from "./errors.js";

export type AuthoredNativeProjection = Pick<
  JobStepArtifact,
  "agentOutputStatuses" | "nativeLocations" | "targets"
>;

/**
 * What a native preflight inspects: the staged package, and optionally the
 * values its caller already settled for that same package in the same
 * boundary.
 *
 * Each value is non-authoritative and replaces only a read the run would
 * make itself, so a supplied manifest is identity-checked as a read one is.
 * The source hash fills the ref handed to the managers and, for a Hook, keys
 * the HookManager's fixture-evidence lookup, whose outcome the preflight
 * discards. No preflight consumer may read either as freshness evidence:
 * staged-byte freshness belongs to publication validation.
 */
interface AuthoredPreflightArgs {
  readonly identity: ExtensionFqnParts;
  readonly packageRoot: string;
  readonly enabled: boolean;
  /** The package hash the caller computed over `packageRoot`. */
  readonly sourceHash?: Effect.Effect<SourceHash, PackageContentHashFailed>;
  /** An earlier strict decode from exactly this staged root and type. */
  readonly preparedManifest?: Effect.Effect<WorkspaceExtensionManifest, ManifestError>;
}

const stagedManifest = (args: AuthoredPreflightArgs, type: ExtensionType) => {
  const read = observeWorkspaceExtensionManifest(args.packageRoot, type);
  return args.preparedManifest === undefined
    ? read
    : args.preparedManifest.pipe(
        Effect.flatMap((observed) =>
          observed.root === args.packageRoot && observed.manifest.type === type
            ? Effect.succeed(observed)
            : read,
        ),
      );
};

/** The staged package's hash: the supplied one, else a fresh hash of the staged root. */
const stagedSourceHash = (args: AuthoredPreflightArgs) =>
  args.sourceHash ?? observePackageContentHash(args.packageRoot);

// Each enabled preflight run reads the workspace documents in one document
// phase: its managers share one decoding of the settings and the lockfile and
// one desired evaluation, or the phase the caller already holds. The phase
// ends when the run returns, so a later run, such as the one under the
// transition lock, observes current documents. Physical destination checks
// keep the caller's live filesystem.

/** Observe the staged subagent source and the configured projection targets. */
const subagentProjection = (args: AuthoredPreflightArgs) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const { manifest, parsedSource } = yield* stagedManifest(args, "subagent").pipe(
      Effect.mapError((cause) =>
        authoringRefused({
          category: "validation",
          detail: "Prepared subagent manifest is invalid",
          cause,
        }),
      ),
    );
    if (
      manifest.type !== "subagent" ||
      manifest.owner !== args.identity.owner ||
      manifest.name !== args.identity.name
    ) {
      return yield* authoringRefused({
        category: "validation",
        detail: "Prepared subagent identity does not match the requested identity",
      });
    }
    const manager = yield* SubagentManager;
    const ref = {
      refType: "workspace" as const,
      type: "subagent" as const,
      scope: location.scope,
      owner: manifest.owner,
      name: manifest.name,
      version: manifest.version,
      location: args.packageRoot,
      sourceHash: yield* stagedSourceHash(args),
      source: {
        type: "workspace" as const,
        owner: manifest.owner,
        name: manifest.name,
        extensionType: "subagent" as const,
      },
      subagent: { name: manifest.name, description: Option.fromUndefinedOr(manifest.description) },
    };
    // Enabling writes the projection, so a differing file AXM has no record of
    // writing refuses first; the observation, from the same package load,
    // only reports it.
    const observation = yield* manager.projectionObservation(ref, {
      sourceRoot: args.packageRoot,
      validateDestinations: true,
      ...(parsedSource === undefined ? {} : { parsedManifest: parsedSource }),
    });
    const outcomes = (observation.agentOutputStatuses ?? []).map((outcome) =>
      outcome.outcome === "current" ? { ...outcome, outcome: "projected" as const } : outcome,
    );
    if (
      outcomes.length > 0 &&
      !outcomes.some((outcome) => outcome.outcome === "projected" || outcome.outcome === "current")
    ) {
      return yield* authoringRefused({
        category: "validation",
        detail: `No configured runtime can materialize this subagent: ${outcomes.map((outcome) => `${outcome.agentId}: ${outcome.reason}`).join("; ")}`,
      });
    }
    const path = yield* Path.Path;
    return {
      agentOutputStatuses: outcomes,
      nativeLocations: observation.nativeLocations ?? [],
      targets: (observation.nativeLocations ?? []).map(
        (unit) =>
          ({
            path: path.relative(location.baseDir, unit.address.path),
            change:
              unit.state === "created"
                ? "created"
                : unit.state === "unchanged"
                  ? "unchanged"
                  : "updated",
            agentIds: unit.configuredConsumers,
          }) satisfies JobStepArtifactTarget,
      ),
    } satisfies AuthoredNativeProjection;
  });

export const preflightAuthoredSubagentProjection = Effect.fn("Authoring.preflightSubagent")(
  function* (args: AuthoredPreflightArgs) {
    if (!args.enabled) return yield* Effect.succeed<AuthoredNativeProjection>({});
    return yield* prepareWorkspaceRead(subagentProjection(args), "observations");
  },
);

/** Observe the staged contributor and the native targets its activation would require. */
const nativeProjection = (args: AuthoredPreflightArgs) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const { manifest } = yield* stagedManifest(args, args.identity.type).pipe(
      Effect.mapError((cause) =>
        authoringRefused({
          category: "validation",
          detail: "Prepared authored package is not valid",
          cause,
        }),
      ),
    );
    if (
      manifest.owner !== args.identity.owner ||
      manifest.name !== args.identity.name ||
      manifest.type !== args.identity.type
    ) {
      return yield* authoringRefused({
        category: "validation",
        detail: "Prepared authored package identity does not match the requested identity",
      });
    }
    const sourceHash = yield* stagedSourceHash(args);
    const details = {
      refType: "workspace" as const,
      scope: location.scope,
      owner: manifest.owner,
      name: manifest.name,
      version: manifest.version,
      location: args.packageRoot,
      sourceHash,
    };
    // This run's manifest decode and package hash for the staged root, owned
    // by this call and handed to the manager it calls; the run under the
    // transition lock reads and hashes for itself.
    const options = {
      nativeInsertionEligibleNames: new Set<string>(),
      preparedManifests: new Map([[manifest.name, { packageRoot: args.packageRoot, manifest }]]),
    };
    const source = { type: "workspace" as const, owner: manifest.owner, name: manifest.name };
    switch (manifest.type) {
      case "rule":
        yield* (yield* RuleManager).prepareProjection(
          [
            {
              ...details,
              type: "rule",
              source: { ...source, extensionType: "rule" },
              rule: { name: manifest.name },
            },
          ],
          options,
        );
        break;
      case "hook":
        yield* (yield* HookManager).prepareProjection(
          [
            {
              ...details,
              type: "hook",
              source: { ...source, extensionType: "hook" },
              hook: { name: manifest.name },
            },
          ],
          {
            ...options,
            preparedContentHashes: new Map([
              [manifest.name, { packageRoot: args.packageRoot, contentHash: sourceHash }],
            ]),
          },
        );
        break;
      case "knowledge":
        yield* (yield* KnowledgeManager).prepareProjection(
          [
            {
              ...details,
              type: "knowledge",
              source: { ...source, extensionType: "knowledge" },
              knowledge: { name: manifest.name },
            },
          ],
          options,
        );
        break;
    }
    return {};
  });

export const hasAuthoredNativePreflight = (type: ExtensionType, enabled: boolean) =>
  enabled && (type === "hook" || type === "rule" || type === "knowledge" || type === "subagent");

/** Inspect staged content against final native destinations before publishing its source. */
export const preflightAuthoredNativeProjection = (
  args: AuthoredPreflightArgs,
): Effect.Effect<
  AuthoredNativeProjection,
  OperationRefused | ExtensionManagerFailure,
  | WorkspaceOperations
  | ManagerRequirements
  | RuleManager
  | HookManager
  | KnowledgeManager
  | SubagentManager
> =>
  Effect.gen(function* () {
    if (!hasAuthoredNativePreflight(args.identity.type, args.enabled)) return {};
    if (args.identity.type === "subagent") return yield* preflightAuthoredSubagentProjection(args);
    return yield* prepareWorkspaceRead(nativeProjection(args), "observations");
  });

/** Attach actual native observations after the authored transition has settled. */
export const authoredNativeArtifact = (args: {
  readonly type: ExtensionType;
  readonly artifact: JobStepArtifact;
  readonly change: InstallChange;
  readonly projected: boolean;
  readonly materialization?: Option.Option<{ readonly observation: MaterializationObservation }>;
}): Effect.Effect<
  InstallArtifactPresentation,
  ExtensionManagerFailure,
  ManagerRequirements | RuleManager | HookManager | KnowledgeManager
> =>
  Effect.gen(function* () {
    const observation =
      args.materialization !== undefined && Option.isSome(args.materialization)
        ? args.materialization.value.observation
        : !args.projected
          ? NO_MATERIALIZATION_OBSERVATION
          : args.type === "rule"
            ? yield* (yield* RuleManager).aggregateProjectionObservation
            : args.type === "hook"
              ? yield* (yield* HookManager).aggregateProjectionObservation
              : args.type === "knowledge"
                ? yield* (yield* KnowledgeManager).aggregateProjectionObservation
                : NO_MATERIALIZATION_OBSERVATION;
    const path = yield* Path.Path;
    const location = yield* WorkspaceLocation;
    const targetPaths = new Set<string>();
    const targets = [
      ...(args.artifact.targets ?? []),
      ...observation.targets.map((target) => ({ ...target, change: args.change })),
    ].filter((target) => {
      const absolute = path.resolve(location.baseDir, target.path);
      if (targetPaths.has(absolute)) return false;
      targetPaths.add(absolute);
      return true;
    });
    return {
      ...args.artifact,
      ...(observation.agentOutputStatuses === undefined
        ? {}
        : { agentOutputStatuses: observation.agentOutputStatuses }),
      ...(observation.agents.length === 0 ? {} : { agents: observation.agents }),
      ...(observation.nativeLocations === undefined
        ? {}
        : { nativeLocations: observation.nativeLocations }),
      targets,
    } satisfies InstallArtifactPresentation;
  });
