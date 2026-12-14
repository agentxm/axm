import { annotateWork, withWork } from "@agentxm/host-primitives/work-observation";
import { createHash } from "node:crypto";
import { platform } from "node:os";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Predicate from "effect/Predicate";
import * as Schema from "effect/Schema";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { fromFileLocation } from "@agentxm/host-primitives";
import { isConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import { resolveHookImplementation } from "@agentxm/extension-model/unstable/hooks/resolution";
import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";
import {
  McpAuthSchema,
  McpBindingSchema,
  McpDistributionSchema,
  decodeMcpServerManifestAt,
  readPluginMcpDefinition,
  resolveMcpInvocation,
  selectMcpDistribution,
} from "../../agent-adapters/index.js";
import {
  acquiredDirectoryForRef,
  copyExtensionDirectory,
  observeSourceRefContentKey,
} from "../../acquisition/index.js";
import {
  CurrentOperationUnit,
  makeWorkspaceObservation,
  StepFailure,
  type ExecutionChange,
  type Plan,
  type PlanRiskCondition,
} from "../../operations/index.js";
import { SourceHostProviders } from "../../sources/index.js";
import {
  ConfiguredAgentOutcomesProvider,
  DesiredStateReader,
  resolveConfiguredExtensionObservations,
  acceptedLockedCanonicalPath,
  acceptedLockedResolutionRef,
  observeMaterializedTreeIntegrity,
  retainedPackageKeyForRef,
  LockfileReader,
  SettingsReader,
  WorkspaceLocation,
  prepareWorkspaceRead,
  observeWorkspaceExtensionManifest,
  freezeWorkspaceValue,
  WorkspaceOperations,
  type TreeIntegrity,
  type WorkspaceLockfileReadFailure,
  type ConfiguredExtensionObservation,
} from "../../workspace-state/index.js";
import {
  describeExecutionSource,
  describeHookBindings,
  describeMcpConnection,
  mcpInputReferences,
  secretReferences,
} from "./execution-declaration.js";

/** Input requests of a Hook's accepted configuration and the bindings its targets select. */
const hookReferences = (
  manifest: Parameters<typeof resolveHookImplementation>[0],
  configuration: unknown,
  targets: ReadonlyArray<string>,
  scope: Parameters<typeof resolveHookImplementation>[2]["scope"],
): string[] => {
  const references = secretReferences(configuration);
  for (const agent of targets) {
    if (!isConfigurableAgentId(agent)) continue;
    const selection = resolveHookImplementation(manifest, agent, { scope, platform: platform() });
    if (selection.status === "selected" || selection.status === "conditional")
      references.push(...secretReferences(selection.implementation.bindings));
  }
  return references;
};

/** Input requests of an MCP connection resolved from its manifest and settings preferences. */
const mcpReferences = (
  manifest: Parameters<typeof resolveMcpInvocation>[0]["manifest"],
  preferences: Omit<Parameters<typeof resolveMcpInvocation>[0], "manifest"> | undefined,
): Option.Option<string[]> => {
  const invocation = resolveMcpInvocation({ manifest, ...preferences });
  return invocation._tag === "blocked"
    ? Option.none()
    : Option.some(mcpInputReferences(invocation.connection));
};

const configurationJson = (value: unknown): string =>
  JSON.stringify(value, (_key, child: unknown) =>
    Predicate.isReadonlyObject(child) && !Array.isArray(child)
      ? Object.fromEntries(
          Object.entries(child).sort(([left], [right]) =>
            left < right ? -1 : left > right ? 1 : 0,
          ),
        )
      : child,
  ) ?? "null";

export const requiresExecutionReview = (plan: Plan<unknown, unknown>) =>
  plan.jobs.some((job) =>
    job.steps.some(
      (step) =>
        step.readiness !== "error" &&
        step.exposureRefs?.some(
          (ref) =>
            ref.refType !== "workspace" && (ref.type === "hook" || ref.type === "mcp-server"),
        ),
    ),
  );

/** Derive review facts from verified package declarations before an execution candidate is sealed. */
export const executionExposureRisks = Effect.fn("executionExposureRisks")(function* (
  plan: Plan<unknown, unknown>,
) {
  if (!requiresExecutionReview(plan)) return [];
  // Candidate preparation fingerprints the materials independently before and
  // after review. All decisions within the review read one freshly selected source.
  return yield* prepareWorkspaceRead(reviewExposure(plan), "live-source");
});

const reviewExposure = Effect.fnUntraced(function* (plan: Plan<unknown, unknown>) {
  const changes: ExecutionChange[] = [];
  const seenChanges = new Set<string>();
  const observer = yield* Effect.serviceOption(ConfiguredAgentOutcomesProvider);
  const desired = yield* Effect.serviceOption(DesiredStateReader);
  const priorGraph = Option.isSome(desired) ? yield* desired.value.graph() : undefined;
  const settings = yield* SettingsReader;
  const location = yield* WorkspaceLocation;
  const lock = yield* LockfileReader;
  const path = yield* Path.Path;
  // A review fetch can publish download progress only under an operation unit.
  const outsideOperationUnit = Option.isNone(yield* Effect.serviceOption(CurrentOperationUnit));
  const steps = plan.jobs.flatMap((job) => job.steps).filter((step) => step.readiness !== "error");
  const exposedHooks = new Set<string>(
    steps.flatMap((step) =>
      (step.exposureRefs ?? []).flatMap((ref) =>
        ref.type === "hook" && ref.refType !== "workspace" ? [ref.hook.name] : [],
      ),
    ),
  );
  const observeCurrent = makeWorkspaceObservation<
    Option.Option<ReadonlyMap<string, ConfiguredExtensionObservation>>,
    WorkspaceLockfileReadFailure
  >();
  for (const step of steps) {
    yield* Effect.scoped(
      Effect.gen(function* () {
        const reviewedRefs = new Set<string>();
        for (const ref of step.exposureRefs ?? []) {
          if (ref.refType === "workspace" || (ref.type !== "hook" && ref.type !== "mcp-server"))
            continue;
          const refKey = configurationJson(ref);
          // Within a step, an equal exact Registry ref yields the same change. Its repeated
          // review is skipped only when that fetch could neither log a lifecycle warning
          // (the Registry returns an exact ref's own warnings) nor publish progress.
          if (
            reviewedRefs.has(refKey) &&
            ref.refType === "registry" &&
            Option.isSome(ref.integrity) &&
            (ref.lifecycleWarnings ?? []).length === 0 &&
            outsideOperationUnit
          )
            continue;
          reviewedRefs.add(refKey);
          const name = ref.type === "hook" ? ref.hook.name : ref.server.name;
          const outcomes = (step.agentOutcomes ?? step.artifact?.agentOutcomes)?.filter(
            (outcome) => outcome.name === name && outcome.extensionType === ref.type,
          );
          const targets = [
            ...new Set(
              outcomes !== undefined && outcomes.length > 0
                ? outcomes
                    .filter(
                      (outcome) => outcome.outcome === "projected" || outcome.outcome === "current",
                    )
                    .map((outcome) => outcome.agentId)
                : (step.artifact?.agents ?? (yield* settings.configuredAgents)),
            ),
          ].sort();
          if (targets.length === 0) continue;
          const change = yield* Effect.scoped(
            Effect.gen(function* () {
              const prior = yield* lock.acceptedEntry(ref.type, name);
              const priorRef = yield* acceptedLockedResolutionRef({ type: ref.type, name });
              const canonical = yield* acceptedLockedCanonicalPath({ type: ref.type, name });
              const fs = yield* FileSystem.FileSystem;
              const priorNode = priorGraph?.nodes.find(
                (node) => node.type === ref.type && node.name === name,
              );
              const verifiedTargets = yield* Effect.gen(function* () {
                if (
                  Option.isNone(observer) ||
                  priorGraph === undefined ||
                  priorNode?.enabled !== true
                )
                  return [];
                // Hooks share a native region. Observe the prior projection once for each
                // exact reader set. MCP connections have independent failure boundaries.
                const key = configurationJson([
                  ref.type,
                  targets,
                  ref.type === "hook" ? null : name,
                ]);
                const current = yield* observeCurrent(
                  key,
                  Effect.gen(function* () {
                    const accepted = ref.type === "hook" ? yield* lock.entries("hook") : undefined;
                    const rows =
                      accepted === undefined
                        ? [
                            {
                              name,
                              targetState: "enabled" as const,
                              installed: Option.isSome(prior),
                            },
                          ]
                        : priorGraph.nodes
                            .filter(
                              (node) =>
                                node.type === "hook" && node.enabled && exposedHooks.has(node.name),
                            )
                            .map(({ name }) => ({
                              name,
                              targetState: "enabled" as const,
                              installed: accepted[name] !== undefined,
                            }));
                    return yield* resolveConfiguredExtensionObservations(observer.value, {
                      type: ref.type,
                      state: "current",
                      scope: location.scope,
                      agentIds: targets,
                      desiredGraph: priorGraph,
                      rows,
                    }).pipe(Effect.option);
                  }),
                );
                if (Option.isNone(current)) return [];
                return (
                  current.value
                    .get(name)
                    ?.agentOutcomes.filter((outcome) => outcome.outcome === "current")
                    .map((outcome) => outcome.agentId) ?? []
                );
              });

              const sameSource =
                Option.isSome(priorRef) &&
                (ref.refType === "local" && priorRef.value.refType === "local"
                  ? retainedPackageKeyForRef(priorRef.value) === retainedPackageKeyForRef(ref)
                  : (yield* observeSourceRefContentKey(priorRef.value)) ===
                    (yield* observeSourceRefContentKey(ref)));
              const source = yield* Effect.gen(function* () {
                // The existing canonical tree was hashed and differs from the accepted integrity.
                let canonicalDiverged = false;
                if (ref.refType !== "registry")
                  return {
                    root: fromFileLocation(ref.location),
                    reused: Option.none<TreeIntegrity>(),
                    canonicalDiverged: false,
                  };
                if (
                  Option.isSome(canonical) &&
                  Option.isSome(priorRef) &&
                  Option.isSome(prior) &&
                  sameSource &&
                  (yield* fs.exists(canonical.value))
                ) {
                  const observed = yield* observeMaterializedTreeIntegrity(canonical.value).pipe(
                    Effect.option,
                  );
                  if (Option.isSome(observed) && observed.value === prior.value.treeIntegrity)
                    return { root: canonical.value, reused: observed, canonicalDiverged: false };
                  canonicalDiverged = Option.isSome(observed);
                }
                const sources = yield* Effect.serviceOption(SourceHostProviders);
                if (Option.isNone(sources))
                  return yield* new StepFailure({
                    category: "internal",
                    detail: "Executable source content is unavailable for review.",
                  });
                const root = (yield* sources.value.fetch(ref)).directory;
                return { root, reused: Option.none<TreeIntegrity>(), canonicalDiverged };
              });
              const sourceRoot = source.root;
              const sourcePackageRoot = yield* acquiredDirectoryForRef(ref, sourceRoot);
              // Review the same payload materialization copies, excluding transport metadata such as .git.
              const packageRoot =
                ref.refType === "registry"
                  ? sourcePackageRoot
                  : yield* (yield* WorkspaceOperations).stagePackage(
                      (snapshot) =>
                        copyExtensionDirectory(sourcePackageRoot, snapshot).pipe(
                          Effect.as(snapshot),
                        ),
                      (cause) => cause,
                    );
              const root = path.join(packageRoot, path.relative(sourcePackageRoot, sourceRoot));
              // The canonical tree that just matched the accepted integrity is the reviewed
              // package itself when no acquired tree replaces it; its digest is not recomputed.
              const reusedTree =
                Option.isSome(canonical) && sourcePackageRoot === canonical.value
                  ? source.reused
                  : Option.none<TreeIntegrity>();
              const reviewsAcceptedTree = Option.isSome(reusedTree) && root === sourcePackageRoot;
              const tree = Option.isSome(reusedTree)
                ? reusedTree.value
                : yield* observeMaterializedTreeIntegrity(packageRoot);
              // Previous input requests of the accepted tree, when the reviewed declarations are it.
              let previousFromReviewed = Option.none<() => Option.Option<string[]>>();
              const native = step.artifact?.nativeLocations ?? [];
              const details: string[] = [];
              let symbolic: string[] = [];
              let configured: unknown;
              let previousConfiguration: unknown;
              if (ref.type === "hook") {
                const { manifest } = yield* observeWorkspaceExtensionManifest(root, "hook");
                const proposed = step.executionPreferences?.find(
                  (value) => value.type === "hook" && value.name === name,
                );
                const accepted = (yield* settings.entries("hook"))[name]?.configuration;
                previousConfiguration = accepted;
                configured = proposed?.type === "hook" ? proposed.configuration : accepted;
                if (reviewsAcceptedTree) {
                  const reviewed = freezeWorkspaceValue(manifest);
                  previousFromReviewed = Option.some(() =>
                    Option.some(hookReferences(reviewed, accepted, targets, location.scope)),
                  );
                }
                const hook = describeHookBindings(manifest, targets, location.scope);
                details.push(...hook.details);
                symbolic.push(...hook.references);
                symbolic.push(...secretReferences(configured));
              } else {
                const proposed = step.executionPreferences?.find(
                  (value) => value.type === "mcp-server" && value.name === name,
                );
                const previous = (yield* settings.entries("mcp-server"))[name];
                const preference =
                  proposed?.type === "mcp-server" &&
                  proposed.authorizeDistributionSelection !== true
                    ? yield* Schema.decodeUnknownEffect(
                        Schema.Struct({
                          distribution: Schema.optional(McpDistributionSchema),
                          bindings: Schema.optional(Schema.Array(McpBindingSchema)),
                          auth: Schema.optional(McpAuthSchema),
                        }),
                      )(proposed)
                    : previous;
                previousConfiguration = {
                  distribution: previous?.distribution,
                  bindings: previous?.bindings,
                  auth: previous?.auth,
                };
                configured = {
                  distribution: preference?.distribution,
                  bindings: preference?.bindings,
                  auth: preference?.auth,
                };
                const nativeComponent =
                  ref.refType === "local" || ref.refType === "git-hosted"
                    ? ref.nativeComponent
                    : undefined;
                if (nativeComponent !== undefined) {
                  const definition = yield* readPluginMcpDefinition(packageRoot, nativeComponent);
                  if (definition.kind !== "remote")
                    return yield* new StepFailure({
                      category: "conflict",
                      detail: "Plugin MCP execution cannot be reviewed for this target.",
                    });
                  details.push(...describeMcpConnection(definition, undefined).details);
                } else {
                  const manifest = yield* decodeMcpServerManifestAt(
                    path.join(root, manifestFilenameForType("mcp-server")),
                  );
                  if (reviewsAcceptedTree) {
                    const reviewed = freezeWorkspaceValue(manifest);
                    previousFromReviewed = Option.some(() => mcpReferences(reviewed, previous));
                  }
                  const selected = selectMcpDistribution({
                    manifest,
                    selector: preference?.distribution,
                    allowUnambiguous:
                      proposed?.type === "mcp-server" &&
                      proposed.authorizeDistributionSelection === true,
                  });
                  const invocation = resolveMcpInvocation({
                    manifest,
                    ...preference,
                    ...(selected._tag === "selected"
                      ? { distribution: selected.candidate.selector }
                      : {}),
                  });
                  if (invocation._tag === "blocked")
                    return yield* new StepFailure({
                      category: "validation",
                      detail:
                        "MCP execution cannot be resolved for review; configure its required inputs.",
                    });
                  configured = {
                    distribution: invocation.distribution,
                    bindings: preference?.bindings,
                    auth: preference?.auth,
                  };
                  const connection = describeMcpConnection(
                    invocation.connection,
                    preference?.auth,
                    { manifest, selector: invocation.distribution },
                  );
                  details.push(...connection.details);
                  symbolic = connection.references;
                }
              }
              const unchangedRegistration =
                targets.every((target) => verifiedTargets.includes(target)) ||
                (Option.isNone(observer) &&
                  native.length > 0 &&
                  native.every(
                    (unit) =>
                      unit.state === "unchanged" &&
                      (unit.ownership === "owned" || unit.ownership === "declared"),
                  ));
              const unchangedExecution =
                Option.isSome(prior) &&
                prior.value.treeIntegrity === tree &&
                Option.isSome(priorRef) &&
                sameSource &&
                configurationJson(configured) === configurationJson(previousConfiguration);
              if (unchangedRegistration && unchangedExecution) return undefined;
              const configurationIdentity = yield* Effect.gen(function* () {
                const input = configurationJson(configured);
                const digest = yield* Effect.sync(() =>
                  createHash("sha256").update(input).digest("hex"),
                );
                yield* annotateWork({
                  "axm.work.count": 1,
                  "axm.work.bytes": Buffer.byteLength(input),
                });
                return digest;
              }).pipe(withWork("axm.hash.execution-configuration"));
              const previousReferences = yield* Effect.gen(function* () {
                if (
                  native.length > 0 &&
                  native.every((unit) => unit.state === "created" && unit.ownership === "absent")
                )
                  return Option.some<string[]>([]);
                if (!unchangedRegistration) return Option.none<string[]>();
                // The reviewed tree already exists and matched the accepted integrity.
                if (Option.isSome(previousFromReviewed)) return previousFromReviewed.value();
                // The canonical tree was already found to differ from the accepted integrity.
                if (source.canonicalDiverged) return Option.none<string[]>();
                if (
                  Option.isNone(prior) ||
                  Option.isNone(canonical) ||
                  !(yield* fs.exists(canonical.value))
                )
                  return Option.none<string[]>();
                if (
                  (yield* observeMaterializedTreeIntegrity(canonical.value)) !==
                  prior.value.treeIntegrity
                )
                  return Option.none<string[]>();
                if (ref.type === "hook") {
                  const { manifest } = yield* observeWorkspaceExtensionManifest(
                    canonical.value,
                    "hook",
                  );
                  return Option.some(
                    hookReferences(manifest, previousConfiguration, targets, location.scope),
                  );
                }
                const nativeComponent =
                  ref.refType === "local" || ref.refType === "git-hosted"
                    ? ref.nativeComponent
                    : undefined;
                if (nativeComponent !== undefined) return Option.none<string[]>();
                const manifest = yield* decodeMcpServerManifestAt(
                  path.join(canonical.value, manifestFilenameForType("mcp-server")),
                );
                return mcpReferences(manifest, (yield* settings.entries("mcp-server"))[name]);
              }).pipe(Effect.catch(() => Effect.succeed(Option.none<string[]>())));
              const requested = [...new Set(symbolic)].sort();
              const registrations = targets.flatMap((target) => {
                if (Option.isNone(prior)) return [{ target, change: "added" as const }];
                if (verifiedTargets.includes(target))
                  return [
                    {
                      target,
                      change: unchangedExecution ? ("unchanged" as const) : ("changed" as const),
                    },
                  ];
                const units = native.filter((unit) => unit.configuredConsumers.includes(target));
                return units.length === 0
                  ? [{ target, change: "unknown" as const }]
                  : units.map((unit) => ({
                      target,
                      change:
                        unit.state === "created"
                          ? ("added" as const)
                          : unit.state === "updated"
                            ? ("changed" as const)
                            : unit.state === "removed"
                              ? ("removed" as const)
                              : unit.state === "unchanged"
                                ? ("unchanged" as const)
                                : ("unknown" as const),
                    }));
              });
              return {
                extensionType: ref.type,
                name,
                source: describeExecutionSource(ref),
                contentIdentity: `${tree}; configuration-sha256:${configurationIdentity}`,
                targets,
                registrations,
                details,
                secretReferences: requested,
                secretReferenceChanges: Option.isSome(previousReferences)
                  ? {
                      previous: "known",
                      added: requested.filter((value) => !previousReferences.value.includes(value)),
                      removed: [...new Set(previousReferences.value)]
                        .filter((value) => !requested.includes(value))
                        .sort(),
                    }
                  : { previous: "unavailable", added: [], removed: [] },
              } satisfies ExecutionChange;
            }),
          ).pipe(
            Effect.mapError((cause) =>
              cause instanceof StepFailure
                ? cause
                : new StepFailure({
                    category: "validation",
                    detail:
                      "External execution cannot be reviewed from its exact package and configuration.",
                    cause,
                  }),
            ),
          );
          if (change !== undefined) {
            const identity = configurationJson(change);
            if (!seenChanges.has(identity)) changes.push(change);
            seenChanges.add(identity);
          }
        }
      }),
    );
  }
  if (changes.length === 0) return [];
  return [
    {
      level: "override-required",
      id: "external-execution-changes",
      policy: "accept-execution-changes",
      requiredFlag: "--accept-execution-changes",
      detail: `Accept external Hook/MCP execution changes. Host permissions and external runtime behavior remain separate. Independent build provenance is not verified.\n${changes.map((change) => `${change.name}: ${change.source}\nRegistrations: ${change.registrations.map((registration) => `${registration.target} (${registration.change})`).join(", ")}\nContent: ${change.contentIdentity}\n${change.details.join("\n")}\nSymbolic inputs: ${change.secretReferences.join(", ") || "none"}\n${change.secretReferenceChanges.previous === "unavailable" ? "Previous input requests could not be established; review all requested inputs." : `Added inputs: ${change.secretReferenceChanges.added.join(", ") || "none"}; removed inputs: ${change.secretReferenceChanges.removed.join(", ") || "none"}`}`).join("\n")}`,
      executionChanges: changes,
    },
  ] satisfies ReadonlyArray<PlanRiskCondition>;
});
