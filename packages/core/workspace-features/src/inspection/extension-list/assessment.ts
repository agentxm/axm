import { extensionRefName } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import * as Effect from "effect/Effect";
import { chunksOf } from "effect/Array";
import { MAX_RESOLUTION_ITEMS } from "@agentxm/registry-protocol/unstable/registry/resolution-metadata";
import * as Option from "effect/Option";
import type * as Config from "effect/Config";
import type { ExtensionIndex } from "@agentxm/registry-protocol/unstable/registry/schema";
import * as Schema from "effect/Schema";
import * as semver from "semver";

import * as Result from "effect/Result";
import { extensionTypeToPlural } from "@agentxm/extension-model/unstable/extensions";
import type { ExtensionInventoryDocument, InventoryEntry } from "../inventory-document.js";
import { RegistryClientFactory, type RegistryClientFailure } from "@agentxm/registry-client";
import { DeprecationViewSchema } from "@agentxm/extension-model/unstable/extensions/deprecation";
import { ArchivalViewSchema } from "@agentxm/extension-model/unstable/extensions/archival";
import {
  resolveSource,
  SourceHostProviders,
  withSharedGitDiscoveryCheckouts,
} from "@agentxm/workspace-kernel/sources";
import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";
import {
  lockEntryToSourceParams,
  type LockEntry,
  type ExtensionInventoryRow,
  DesiredStateReader,
  desiredStateProblemText,
  effectiveDesiredConstraint,
  type DesiredStateGraph,
} from "@agentxm/workspace-kernel/workspace-state";
import { isWorkspaceSourceLocator } from "@agentxm/extension-model/unstable/sources/workspace";
import { VersionSchema } from "@agentxm/extension-model/unstable/version-constraints";
import { checkCurrency } from "../version-currency/check-currency.js";
import { WorkspaceInspectionFailed } from "../errors.js";
import { kernelFailureToStepFailure } from "@agentxm/workspace-kernel/reconciliation";

export type ExtensionListFilter = ExtensionInventoryDocument["filter"];

const AssessmentStateSchema = Schema.Literals([
  "not-checked",
  "current",
  "available",
  "changed",
  "active",
  "deprecated",
  "archived",
  "unknown",
  "not-applicable",
] as const);

export const ExtensionAssessmentSchema = Schema.Struct({
  state: AssessmentStateSchema,
  reason: Schema.optional(Schema.String),
  installedVersion: Schema.optional(Schema.String),
  constraint: Schema.optional(Schema.String),
  latestMatching: Schema.optional(Schema.String),
  latestAvailable: Schema.optional(Schema.String),
  installedRevision: Schema.optional(Schema.String),
  currentRevision: Schema.optional(Schema.String),
  deprecation: Schema.optional(DeprecationViewSchema),
  archival: Schema.optional(ArchivalViewSchema),
});

export type ExtensionAssessment = typeof ExtensionAssessmentSchema.Type;

type RegistryAcceptedEntry = Extract<LockEntry, { readonly source: { readonly type: "registry" } }>;
type GitAcceptedEntry = Extract<LockEntry, { readonly source: { readonly type: "git" } }>;

const isRegistryAcceptedEntry = (entry: LockEntry): entry is RegistryAcceptedEntry =>
  entry.source.type === "registry";
const isGitAcceptedEntry = (entry: LockEntry): entry is GitAcceptedEntry =>
  entry.source.type === "git";

const decodeInstalledVersion = (value: string, ref: string) =>
  Schema.decodeUnknownEffect(VersionSchema)(value).pipe(
    Effect.mapError(
      () =>
        new WorkspaceInspectionFailed({
          category: "validation",
          detail: `Accepted version for ${ref} is invalid`,
        }),
    ),
  );

type RegistryMetadataResult = Result.Result<
  Option.Option<ExtensionIndex>,
  RegistryClientFailure | Config.ConfigError
>;

const registryAssessment = Effect.fn("Workspace.registryExtensionAssessment")(function* (
  item: ExtensionInventoryRow,
  filter: Exclude<ExtensionListFilter, "all">,
  record: RegistryAcceptedEntry,
  graph: DesiredStateGraph,
  observed: RegistryMetadataResult,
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
  const installedVersion = yield* decodeInstalledVersion(
    record.resolved.version,
    `${record.identity.owner}/${extensionTypeToPlural[item.type]}/${record.identity.name}`,
  );
  // Currency is judged within the range the desired-state graph owns for the
  // extension: every direct declaration and Pack that constrains it, never
  // the range one declaring route happens to carry.
  const effective = effectiveDesiredConstraint(graph, { type: item.type, name: item.name });
  if (Result.isFailure(effective)) {
    return {
      state: "unknown",
      reason: desiredStateProblemText(effective.failure),
      installedVersion,
    } satisfies ExtensionAssessment;
  }
  const constraint = effective.success.range;
  const currency = checkCurrency(installedVersion, constraint, index.value);
  const updateAvailable = Option.exists(currency.latestMatching, (latestMatching) =>
    semver.gt(latestMatching, installedVersion),
  );
  return {
    state: updateAvailable ? "available" : "current",
    installedVersion,
    ...Option.match(constraint, {
      onNone: () => ({}),
      onSome: (value) => ({ constraint: value }),
    }),
    ...Option.match(currency.latestMatching, {
      onNone: () => ({}),
      onSome: (value) => ({ latestMatching: value }),
    }),
    latestAvailable: currency.latestAvailable,
  } satisfies ExtensionAssessment;
});

const gitAssessment = Effect.fn("Workspace.gitExtensionAssessment")(function* (
  item: ExtensionInventoryRow,
  record: GitAcceptedEntry,
) {
  const providers = yield* SourceHostProviders;
  const source = yield* resolveSource(printSourceParams(lockEntryToSourceParams(record))).pipe(
    Effect.result,
  );
  if (source._tag === "Failure") {
    return {
      state: "unknown",
      reason: kernelFailureToStepFailure(source.failure).detail,
    } satisfies ExtensionAssessment;
  }
  const refs = yield* providers
    .find(source.success, {
      names: [item.name],
      type: item.type,
      owner: Option.none(),
      versionRange: Option.none(),
    })
    .pipe(Effect.result);
  if (refs._tag === "Failure") {
    return {
      state: "unknown",
      reason: kernelFailureToStepFailure(refs.failure).detail,
    } satisfies ExtensionAssessment;
  }
  const match = refs.success.find(
    (ref) => ref.type === item.type && extensionRefName(ref) === item.name,
  );
  if (match === undefined || match.refType !== "git-hosted") {
    return {
      state: "unknown",
      reason: "Source revision could not be compared",
    } satisfies ExtensionAssessment;
  }
  return {
    state:
      match.gitTreeSha === record.resolved.tree && match.gitCommitSha === record.resolved.commit
        ? "current"
        : "changed",
    installedRevision: `${record.resolved.commit}:${record.resolved.tree}`,
    currentRevision: `${match.gitCommitSha}:${match.gitTreeSha}`,
  } satisfies ExtensionAssessment;
});

const localAssessment = (
  item: ExtensionInventoryRow,
  record: LockEntry | undefined,
  graph: DesiredStateGraph,
): ExtensionAssessment | undefined => {
  if (
    graph.nodes.some(
      (node) => node.type === item.type && node.name === item.name && node.authority === "inline",
    )
  )
    return {
      state: "not-applicable",
      reason: "Inline configuration has no external release; use axm sync to reconcile it.",
    };
  if (item.installed === null)
    return {
      state: "unknown",
      reason: "Installation presence could not be observed.",
    } satisfies ExtensionAssessment;
  if (!item.installed) return { state: "not-applicable" } satisfies ExtensionAssessment;
  // Desired state does not reach these packages, so no accepted source applies.
  if (item.classification.lifecycle === "leftover") {
    return {
      state: "not-applicable",
      reason: "Installed package is not configured",
    } satisfies ExtensionAssessment;
  }
  if (item.classification.lifecycle === "undeclared") {
    return {
      state: "not-applicable",
      reason: "Authored package is not declared",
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

const assessItems = Effect.fn("Workspace.assessExtensionListItems")(function* (
  entries: ReadonlyArray<InventoryEntry>,
  filter: Exclude<ExtensionListFilter, "all">,
) {
  const graph = yield* (yield* DesiredStateReader).graph();
  const observations = entries.map(({ item, record }, position) => ({
    item,
    record,
    position,
    local: localAssessment(item, record, graph),
  }));
  const factory = yield* RegistryClientFactory;
  const assess = ({ item, record, local }: (typeof observations)[number]) => {
    if (local !== undefined) return Effect.succeed(local);
    if (filter === "outdated" && record !== undefined && isGitAcceptedEntry(record))
      return gitAssessment(item, record);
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
          !isRegistryAcceptedEntry(record)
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
            return yield* Effect.forEach(group, ({ item, record, position }, index) =>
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
                  assessment: yield* registryAssessment(item, filter, record, graph, observed),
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

/**
 * Assess each listed item under the filter. Entries that accept one Git URL
 * and revision are compared against one shared discovery checkout.
 */
export const assessExtensionListItems = (
  items: ReadonlyArray<InventoryEntry>,
  filter: Exclude<ExtensionListFilter, "all">,
) => withSharedGitDiscoveryCheckouts(assessItems(items, filter));
