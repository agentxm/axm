import * as Effect from "effect/Effect";
import { SETTINGS_FILENAME } from "@agentxm/extension-model/unstable/workspace-files";
import { chunksOf } from "effect/Array";
import { MAX_RESOLUTION_ITEMS } from "@agentxm/registry-protocol/unstable/registry/resolution-metadata";
import * as Option from "effect/Option";
import type * as Config from "effect/Config";
import type { ExtensionIndex } from "@agentxm/registry-protocol/unstable/registry/schema";
import * as Schema from "effect/Schema";
import * as semver from "semver";

import * as Result from "effect/Result";
import type { ReleaseAgeEvaluation } from "@agentxm/extension-model/unstable/extensions/release-age";
import type { ExtensionInventoryDocument, InventoryEntry } from "../inventory-document.js";
import { RegistryClientFactory, type RegistryClientFailure } from "@agentxm/registry-client";
import { DeprecationViewSchema } from "@agentxm/extension-model/unstable/extensions/deprecation";
import { ArchivalViewSchema } from "@agentxm/extension-model/unstable/extensions/archival";
import { assessGitSelector, listRemoteRefs } from "@agentxm/workspace-kernel/sources";
import {
  isRegistryLockEntry,
  isGitLockEntry,
  type LockEntry,
  type ExtensionInventoryRow,
  DesiredStateReader,
  desiredStateProblemText,
  desiredNodeKey,
  type DesiredExtensionNode,
} from "@agentxm/workspace-kernel/workspace-state";
import { isWorkspaceSourceLocator } from "@agentxm/extension-model/unstable/sources/workspace";
import {
  assessNamedRegistryVersions,
  evaluationForDesiredNode,
  makeConfiguredReleaseAgePolicy,
  ReleaseAgePosture,
} from "@agentxm/workspace-kernel/resolution";
import { WorkspaceInspectionFailed } from "../errors.js";
import { kernelFailureToStepFailure } from "@agentxm/workspace-kernel/reconciliation";

export type ExtensionListFilter = ExtensionInventoryDocument["filter"];

const ageEvidence = {
  version: Schema.String,
  publishedAt: Schema.String,
  eligibleAt: Schema.String,
  minimumReleaseAgeSeconds: Schema.Number,
};
const heldRelease = Schema.Struct(ageEvidence);
const currency = {
  installedVersion: Schema.String,
  constraint: Schema.optionalKey(Schema.String),
  latestStable: Schema.optionalKey(Schema.String).annotate({
    description: "Highest non-yanked stable release before workspace constraints and age policy.",
  }),
};

export const ExtensionAssessmentSchema = Schema.Union([
  Schema.Struct({ state: Schema.Literal("not-checked") }),
  Schema.Struct({
    state: Schema.Literal("not-applicable"),
    reason: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({
    state: Schema.Literal("unknown"),
    reason: Schema.String,
    installedVersion: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({
    state: Schema.Literals(["active", "deprecated", "archived"]),
    deprecation: Schema.optionalKey(DeprecationViewSchema),
    archival: Schema.optionalKey(ArchivalViewSchema),
  }),
  Schema.Struct({
    state: Schema.Literals(["current", "changed"]),
    installedRevision: Schema.String,
    currentRevision: Schema.String,
  }),
  Schema.Struct({
    ...currency,
    state: Schema.Literal("held"),
    holdback: heldRelease,
    selectedVersion: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({
    ...currency,
    state: Schema.Literals(["current", "available"]),
    selectedVersion: Schema.String,
    holdback: Schema.optionalKey(heldRelease),
    exception: Schema.optionalKey(
      Schema.Struct({
        ...ageEvidence,
        bypassCause: Schema.Literal("exclude"),
        exceptionScope: Schema.Literals(["project", "user"]),
      }),
    ),
  }),
]);

export type ExtensionAssessment = typeof ExtensionAssessmentSchema.Type;

type RegistryAcceptedEntry = Extract<LockEntry, { readonly source: { readonly type: "registry" } }>;
type GitAcceptedEntry = Extract<LockEntry, { readonly source: { readonly type: "git" } }>;

type RegistryMetadataResult = Result.Result<
  Option.Option<ExtensionIndex>,
  RegistryClientFailure | Config.ConfigError
>;

const registryAssessment = Effect.fn("Workspace.registryExtensionAssessment")(function* (
  item: ExtensionInventoryRow,
  filter: Exclude<ExtensionListFilter, "all">,
  record: RegistryAcceptedEntry,
  node: DesiredExtensionNode | undefined,
  observed: RegistryMetadataResult,
  evaluation: Effect.Effect<ReleaseAgeEvaluation, WorkspaceInspectionFailed>,
) {
  if (Result.isFailure(observed))
    return {
      state: "unknown",
      reason: kernelFailureToStepFailure(observed.failure).detail,
    } satisfies ExtensionAssessment;
  const index = observed.success;
  if (Option.isNone(index)) {
    return {
      state: "unknown",
      reason: "Extension index was not found",
    } satisfies ExtensionAssessment;
  }
  if (filter !== "outdated") {
    const { archival, deprecation } = index.value;
    return {
      state: archival !== null ? "archived" : deprecation !== null ? "deprecated" : "active",
      ...(archival === null ? {} : { archival }),
      ...(deprecation === null ? {} : { deprecation }),
    } satisfies ExtensionAssessment;
  }
  const installedVersion = record.resolved.version;
  // Currency is judged within the range the desired-state graph owns for the
  // extension: every direct declaration and Pack that constrains it, never
  // the range one declaring route happens to carry.
  if (node === undefined)
    return {
      state: "unknown",
      reason: "No desired version request could be established",
      installedVersion,
    } satisfies ExtensionAssessment;
  const effective = node.constraint;
  if (Result.isFailure(effective)) {
    return {
      state: "unknown",
      reason: desiredStateProblemText(effective.failure),
      installedVersion,
    } satisfies ExtensionAssessment;
  }
  const constraint = effective.success.range;
  const { decision, probeCandidates } = assessNamedRegistryVersions(index.value, {
    type: item.type,
    name: record.identity.name,
    owner: record.identity.owner,
    accepted: record.resolved,
    versionRange: constraint,
    releaseAgeEvaluation: evaluationForDesiredNode(yield* evaluation, node),
  });
  const base = {
    installedVersion,
    ...(Option.isSome(constraint) ? { constraint: constraint.value } : {}),
  };
  switch (decision.kind) {
    case "not_found":
    case "version_unsatisfied":
      return {
        ...base,
        state: "unknown",
        reason: "No visible Registry release satisfies the effective version request",
      } satisfies ExtensionAssessment;
    case "policy_held":
      return semver.compareBuild(decision.candidate.version, installedVersion) > 0
        ? ({ ...base, state: "held", holdback: decision.candidate } satisfies ExtensionAssessment)
        : ({
            ...base,
            state: "unknown",
            reason: "No eligible release matches the accepted version",
          } satisfies ExtensionAssessment);
    case "selected":
    case "excepted": {
      const selection = {
        ...base,
        selectedVersion: decision.version,
        ...(decision.newestVisible === undefined ? {} : { latestStable: decision.newestVisible }),
      };
      const holdback = decision.kind === "selected" ? decision.newerHeld : undefined;
      if (semver.compareBuild(decision.version, installedVersion) > 0) {
        if (probeCandidates !== undefined)
          return {
            ...base,
            state: "unknown",
            reason: `Release ${decision.version} needs an AXM CLI compatibility check during update.`,
          } satisfies ExtensionAssessment;
        return {
          ...selection,
          state: "available",
          ...(holdback === undefined ? {} : { holdback }),
          ...(decision.kind === "excepted" && decision.exception.bypassCause === "exclude"
            ? { exception: { ...decision.bypassed, ...decision.exception } }
            : {}),
        } satisfies ExtensionAssessment;
      }
      if (holdback !== undefined && semver.compareBuild(holdback.version, installedVersion) > 0)
        return { ...selection, state: "held", holdback } satisfies ExtensionAssessment;
      if (decision.version !== installedVersion)
        return {
          ...base,
          state: "unknown",
          reason: `Registry selects ${decision.version} instead of the accepted version`,
        } satisfies ExtensionAssessment;
      return { ...selection, state: "current" } satisfies ExtensionAssessment;
    }
  }
});

const gitAssessment = Effect.fn("Workspace.gitExtensionAssessment")(function* (
  record: GitAcceptedEntry,
) {
  const remote = yield* listRemoteRefs(record.source.url.href).pipe(Effect.result);
  if (Result.isFailure(remote))
    return {
      state: "unknown",
      reason: kernelFailureToStepFailure(remote.failure).detail,
    } satisfies ExtensionAssessment;
  const selection = assessGitSelector(record.source.revision, remote.success);
  switch (selection.kind) {
    case "unknown":
      return {
        state: "unknown",
        reason: "The recorded Git revision was not advertised",
      } satisfies ExtensionAssessment;
    case "tag":
    case "commit":
      return {
        state: "not-applicable",
        reason: "The accepted Git selector is pinned",
      } satisfies ExtensionAssessment;
    case "branch":
      return {
        state: selection.commit === record.resolved.commit ? "current" : "changed",
        installedRevision: record.resolved.commit,
        currentRevision: selection.commit,
      } satisfies ExtensionAssessment;
  }
});

const localAssessment = (
  item: ExtensionInventoryRow,
  record: LockEntry | undefined,
  node: DesiredExtensionNode | undefined,
): ExtensionAssessment | undefined => {
  if (node?.authority === "inline")
    return {
      state: "not-applicable",
      reason: `Set up directly in ${SETTINGS_FILENAME}, so there is no extension to update.`,
    };
  if (item.installed === null)
    return {
      state: "unknown",
      reason: "Installation presence could not be observed.",
    } satisfies ExtensionAssessment;
  if (!item.installed) return { state: "not-applicable" } satisfies ExtensionAssessment;
  // Desired state does not reach these packages, so no accepted source applies.
  if (item.management === "leftover") {
    return {
      state: "not-applicable",
      reason: "Installed extension is not configured",
    } satisfies ExtensionAssessment;
  }
  if (item.management === "undeclared") {
    return {
      state: "not-applicable",
      reason: "Authored extension is not declared",
    } satisfies ExtensionAssessment;
  }
  if (item.source !== undefined && isWorkspaceSourceLocator(item.source)) {
    return { state: "not-applicable" } satisfies ExtensionAssessment;
  }
  if (record === undefined) {
    return {
      state: "unknown",
      reason: "Installed extension has no accepted external resolution",
    } satisfies ExtensionAssessment;
  }
  return undefined;
};

export const assessExtensionListItems = Effect.fn("Workspace.assessExtensionListItems")(function* (
  entries: ReadonlyArray<InventoryEntry>,
  filter: Exclude<ExtensionListFilter, "all">,
) {
  const graph = yield* DesiredStateReader.graph;
  const desired = new Map(graph.nodes.map((node) => [desiredNodeKey(node.type, node.name), node]));
  const observations = entries.map(({ item, record }, position) => {
    const node = desired.get(desiredNodeKey(item.type, item.name));
    return { item, record, node, position, local: localAssessment(item, record, node) };
  });
  // This query reports the workspace policy as configured. A one-shot change
  // to admission belongs to an operation. Read once, only on Registry demand.
  const policy = yield* makeConfiguredReleaseAgePolicy().pipe(
    Effect.provideService(ReleaseAgePosture, "enforce"),
  );
  const evaluation = policy.read.pipe(
    Effect.mapError(
      (cause) =>
        new WorkspaceInspectionFailed({
          category: "validation",
          detail: kernelFailureToStepFailure(cause).detail,
        }),
    ),
  );
  const factory = yield* RegistryClientFactory;
  const assess = ({ record, local }: (typeof observations)[number]) => {
    if (local !== undefined) return Effect.succeed(local);
    if (filter === "outdated" && record !== undefined && isGitLockEntry(record))
      return gitAssessment(record);
    return Effect.succeed<ExtensionAssessment>({ state: "not-applicable" });
  };
  const results = yield* Effect.forEach(chunksOf(observations, MAX_RESOLUTION_ITEMS), (batch) =>
    Effect.gen(function* () {
      type Observation = (typeof observations)[number];
      const groups = new Map<
        string,
        Array<Observation & { readonly record: RegistryAcceptedEntry }>
      >();
      const other: Observation[] = [];
      for (const observation of batch) {
        const { record } = observation;
        if (
          observation.local !== undefined ||
          record === undefined ||
          !isRegistryLockEntry(record)
        ) {
          other.push(observation);
          continue;
        }
        const group = groups.get(record.source.url.href) ?? [];
        group.push({ ...observation, record });
        groups.set(record.source.url.href, group);
      }
      const registry = yield* Effect.forEach(
        [...groups.values()],
        (group) =>
          Effect.gen(function* () {
            const first = group[0];
            if (first === undefined) return [];
            const selected = yield* factory.forEndpoint(first.record.source.url).pipe(
              Effect.flatMap((client) =>
                client.selectMany(
                  group.map(({ item, record }) => ({
                    owner: record.identity.owner,
                    type: item.type,
                    name: record.identity.name,
                  })),
                ),
              ),
              Effect.result,
            );
            return yield* Effect.forEach(group, ({ item, record, node, position }, index) =>
              Effect.gen(function* () {
                const observed = Result.isFailure(selected)
                  ? Result.fail(selected.failure)
                  : selected.success[index];
                if (observed === undefined)
                  return yield* Effect.die("Registry selection omitted an assessment identity");
                return {
                  position,
                  item,
                  record,
                  assessment: yield* registryAssessment(
                    item,
                    filter,
                    record,
                    node,
                    observed,
                    evaluation,
                  ),
                };
              }),
            );
          }),
        { concurrency: Math.max(1, groups.size) },
      );
      const independent = yield* Effect.forEach(
        other,
        (observation) =>
          Effect.gen(function* () {
            const { position, item, record } = observation;
            return { position, item, record, assessment: yield* assess(observation) };
          }),
        { concurrency: 6 },
      );
      return [...registry.flat(), ...independent];
    }),
  );
  return results.flat().sort((left, right) => left.position - right.position);
});
