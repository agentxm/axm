/** Explicit replacement or removal of installed, deprecated Registry extensions. */
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { sameRegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { RegistryClientFactory } from "@agentxm/registry-client";
import type { BundledAxmSkillAsset } from "@agentxm/extension-kinds/skills";
import {
  buildReconciliationClosure,
  StepFailureConversion,
  type InstallStepRequirements,
} from "@agentxm/workspace-kernel/reconciliation";
import {
  DesiredStateReader,
  observeDesiredUsableCanonical,
  desiredIdentityFqn,
  originsOutsidePacks,
  type DesiredExtensionNode,
  WorkspaceLocation,
  acceptedResolutionRef,
  prepareWorkspaceRead,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  type PlanExecution,
  type Plan,
  type OperationWarning,
  type PlanRiskCondition,
  installRefused,
  unitIdOf,
} from "@agentxm/workspace-kernel/operations";
import {
  prepareExecutionCandidate,
  resolveExecutionCandidate,
} from "@agentxm/workspace-kernel/planning";
import { prepareCompositeInstallExtensions } from "./install/install-extensions.js";
import {
  prepareCompositeUninstallExtensions,
  type PrepareUninstallRequirements,
} from "./uninstall/uninstall-extensions.js";
import { withReleaseAge } from "./release-age.js";
import { resolveRootUninstallIntent } from "./uninstall/root-intent.js";

type Archive = Extract<OperationWarning, { readonly archival: unknown }>;
type Notice = Extract<OperationWarning, { readonly deprecation: unknown }>;
type MigrationAction = "replace" | "remove" | "keep";
export interface MigrationRow {
  readonly source: string;
  readonly reason: Notice["deprecation"]["reason"];
  readonly guidance: Notice["deprecation"];
  readonly installedReplacement: boolean;
  readonly registry: string | undefined;
  readonly archival: Archive["archival"] | undefined;
  readonly members: ReadonlyArray<{
    readonly name: string;
    readonly archival: Archive["archival"] | undefined;
    readonly retainedBy: ReadonlyArray<string>;
  }>;
  readonly replacement?: string;
  readonly restriction?: string;
  readonly actions: ReadonlyArray<MigrationAction>;
  readonly recommended: MigrationAction;
}

// Only an independent, enabled installation from the same Registry survives
// withdrawal. A Pack member on its own is not a substitute for a direct install.
const installedSuccessor = Effect.fn("MigrateDeprecated.installedSuccessor")(function* (
  source: DesiredExtensionNode | undefined,
  target: DesiredExtensionNode | undefined,
) {
  if (
    source === target ||
    source?.identity.authority !== "registry" ||
    source.identity.registry.endpoint === undefined ||
    target?.identity.authority !== "registry" ||
    target.identity.registry.endpoint === undefined ||
    !sameRegistryEndpoint(source.identity.registry.endpoint, target.identity.registry.endpoint) ||
    !target.enabled ||
    !target.origins.some((origin) => origin.type === "settings")
  )
    return undefined;
  const { usable } = yield* observeDesiredUsableCanonical(target);
  if (
    Option.isNone(usable) ||
    usable.value.ref.refType !== "registry" ||
    !target.identity.fqn.startsWith(usable.value.ref.owner + "/") ||
    !sameRegistryEndpoint(source.identity.registry.endpoint, usable.value.ref.source.location)
  )
    return undefined;
  return { name: target.identity.fqn, path: usable.value.observation.path };
});

const review = Effect.fn("MigrateDeprecated.review")(function* (
  notices: ReadonlyArray<Notice | Archive>,
) {
  const graph = yield* DesiredStateReader.graph;
  const byFqn = new Map(
    graph.nodes.flatMap((node) =>
      node.identity.authority === "registry" ? [[node.identity.fqn, node] as const] : [],
    ),
  );
  const unique = new Map(
    notices.flatMap((notice) =>
      "deprecation" in notice ? [[notice.extensionRef, notice.deprecation] as const] : [],
    ),
  );
  const archives = new Map(
    notices.flatMap((notice) =>
      "archival" in notice ? [[notice.extensionRef, notice.archival] as const] : [],
    ),
  );
  const rows: MigrationRow[] = [];
  for (const [source, deprecation] of unique) {
    const node = byFqn.get(source);
    const packs =
      node?.origins.flatMap((origin) => (origin.type === "pack" ? [origin.pack.fqn] : [])) ?? [];
    const reason = deprecation.reason;
    const replacement = successor(deprecation);
    const managed = packs.length > 0 || node === undefined;
    const installedReplacement =
      !managed &&
      node?.enabled === true &&
      replacement !== undefined &&
      (yield* installedSuccessor(node, byFqn.get(replacement))) !== undefined;
    const members =
      node?.type !== "pack"
        ? []
        : graph.nodes
            .flatMap((member) => {
              if (
                !member.origins.some(
                  (origin) => origin.type === "pack" && origin.pack.fqn === source,
                )
              )
                return [];
              const name = Option.getOrElse(desiredIdentityFqn(member.identity), () => member.name);
              return [
                {
                  name,
                  archival: archives.get(name),
                  retainedBy: originsOutsidePacks(member, [source])
                    .map((origin) => (origin.type === "settings" ? "axm.json" : origin.pack.fqn))
                    .sort(),
                },
              ];
            })
            .sort((a, b) => a.name.localeCompare(b.name));
    const restriction =
      packs.length > 0
        ? `Managed by ${packs.join(", ")}`
        : node === undefined
          ? "No direct Registry installation"
          : !node.enabled
            ? "Disabled"
            : reason === "superseded" && !replacement
              ? "Replacement unavailable"
              : undefined;
    const replace = replacement !== undefined && restriction === undefined && !installedReplacement;
    rows.push({
      source,
      reason,
      guidance: deprecation,
      archival: archives.get(source),
      registry:
        node?.identity.authority === "registry" ? node.identity.registry.endpoint?.href : undefined,
      installedReplacement,
      members,
      ...(replacement === undefined ? {} : { replacement }),
      ...(restriction === undefined ? {} : { restriction }),
      actions: managed ? ["keep"] : replace ? ["replace", "remove", "keep"] : ["remove", "keep"],
      recommended: replace
        ? "replace"
        : !managed && (reason === "obsolete" || installedReplacement)
          ? "remove"
          : "keep",
    });
  }
  return rows;
}, prepareWorkspaceRead("observations"));

const inspect = Effect.fn("MigrateDeprecated.inspect")(function* (fqn: string) {
  const source = yield* Effect.fromResult(resolveRootUninstallIntent(fqn));
  const node = (yield* DesiredStateReader.graph).nodes.find(
    (entry) => entry.type === source.type && entry.name === source.name,
  );
  if (node === undefined) {
    return yield* installRefused({
      category: "not_found",
      detail: `${fqn} is not installed in this workspace`,
    });
  }
  const memberPacks = node.origins.flatMap((origin) =>
    origin.type === "pack" ? [origin.pack.fqn] : [],
  );
  if (memberPacks.length > 0) {
    return yield* installRefused({
      category: "conflict",
      detail: `${fqn} is installed through ${memberPacks.join(", ")}; ask the pack publisher to update its dependency`,
    });
  }
  const accepted = yield* acceptedResolutionRef({
    type: source.type,
    name: source.name,
    desired: node,
  });
  if (
    Option.isNone(accepted) ||
    accepted.value.refType !== "registry" ||
    accepted.value.owner !== source.owner ||
    node.identity.authority !== "registry" ||
    node.identity.fqn !== fqn ||
    node.identity.registry.endpoint === undefined ||
    !sameRegistryEndpoint(node.identity.registry.endpoint, accepted.value.source.location)
  ) {
    return yield* installRefused({
      category: "conflict",
      detail: `${fqn} is not an accepted Registry extension in this workspace`,
    });
  }
  const client = yield* RegistryClientFactory.forEndpoint(accepted.value.source.location);
  const index = yield* client.getExtensionIndex({
    owner: accepted.value.owner,
    type: accepted.value.type,
    name: accepted.value.name,
  });
  if (Option.isNone(index) || index.value.deprecation === null) {
    return yield* installRefused({
      category: "conflict",
      detail: `${fqn} is no longer deprecated in the Registry`,
    });
  }
  const deprecation = index.value.deprecation;
  const sourceName = node.identity.registry.sourceName;
  const replacement = successor(deprecation);
  const existing =
    node.enabled && replacement !== undefined
      ? yield* installedSuccessor(
          node,
          (yield* DesiredStateReader.graph).nodes.find(
            (entry) =>
              entry.identity.authority === "registry" && entry.identity.fqn === replacement,
          ),
        )
      : undefined;
  return { deprecation, sourceName, enabled: node.enabled, existing };
});

const successor = (deprecation: Notice["deprecation"]) =>
  deprecation.reason === "superseded" && deprecation.replacement.status === "available"
    ? deprecation.replacement.fqn
    : undefined;

type Change = {
  readonly source: string;
  readonly sourceName: string | undefined;
  readonly replacement?: string;
  readonly existing?: { readonly name: string; readonly path: string } | undefined;
};

const preparePlan = Effect.fn("MigrateDeprecated.preparePlan")(function* (
  changes: ReadonlyArray<Change>,
  options: { readonly interactive: boolean; readonly summary: string; readonly label: string },
) {
  // The workspace keys installations by type and local name, independently of owner.
  const localKey = (fqn: string) => fqn.slice(fqn.indexOf("/"));
  const removalsByKey = new Set(changes.map((change) => localKey(change.source)));
  const targets = new Map<string, string>();
  for (const { sourceName, replacement, existing } of changes) {
    if (existing && removalsByKey.has(localKey(existing.name))) {
      return yield* installRefused({
        category: "conflict",
        detail: `This migration also removes the installed successor ${existing.name}. Review the selections separately.`,
      });
    }
    if (replacement === undefined) continue;
    const locator = sourceName === undefined ? replacement : `${sourceName}:${replacement}`;
    const key = localKey(replacement);
    if (removalsByKey.has(key) || (targets.has(key) && targets.get(key) !== locator)) {
      return yield* installRefused({
        category: "conflict",
        detail: `Conflicting migration choices for ${replacement}. Review the selections separately.`,
      });
    }
    targets.set(key, locator);
  }
  const installs = yield* Effect.forEach([...targets.values()], (replacementFqn) =>
    prepareCompositeInstallExtensions({
      type: Option.none(),
      subject: { kind: "source", source: replacementFqn },
      selectors: {},
      all: false,
      localName: Option.none(),
      bind: [],
      bindEnv: [],
      nonInteractive: true,
      planName: `Install ${replacementFqn}`,
      planDescription: Option.none(),
    }),
  );
  const removals = yield* Effect.forEach(changes, ({ source }) =>
    prepareCompositeUninstallExtensions({ type: Option.none(), selector: source }),
  );
  const children = [...installs, ...removals].map((candidate) => candidate.execution);
  const location = yield* WorkspaceLocation;
  const conversion = yield* StepFailureConversion;
  const withdrawalSteps = removals.flatMap((child) =>
    child.execution.plan.jobs.flatMap((job) => job.steps),
  );
  const steps = [
    ...installs.flatMap((child) => child.execution.plan.jobs.flatMap((job) => job.steps)),
    ...withdrawalSteps,
  ];
  const closure = yield* buildReconciliationClosure<
    never,
    InstallStepRequirements | BundledAxmSkillAsset | PrepareUninstallRequirements
  >({
    toStepFailure: conversion.toStepFailure,
    label: options.label,
    message: options.summary,
    artifact: { path: options.label, scope: location.scope, change: "updated" },
    children: steps.map((step) => ({ step, coverage: "eligible" as const })),
    validate: Effect.void,
  });
  const risks: PlanRiskCondition[] = children.flatMap((child) => child.plan.riskConditions ?? []);
  if (options.interactive) {
    risks.push({
      level: "confirmable",
      consent: "interactive-only",
      id: "migration-selection",
      detail: "Confirm the selected replacements and removals together.",
    });
  }
  const plan: Plan<InstallStepRequirements | BundledAxmSkillAsset | PrepareUninstallRequirements> =
    {
      _tag: "Plan",
      name: `Migrate ${options.label}`,
      description: Option.some(options.summary),
      presentation: {
        removalIds: withdrawalSteps.map(unitIdOf),
        verb: { imperative: "migrate", past: "Migrated", gerund: "Migrating" },
        subject: { singular: "extension", plural: "extensions", batchSize: changes.length },
      },
      jobs: [{ concurrency: 1, steps: [closure] }],
      riskConditions: risks,
      materialPaths: changes.flatMap(({ existing }) => (existing ? [existing.path] : [])),
    };
  const combined = installs.reduce(
    (result, child) => withReleaseAge(result, child.execution.plan.releaseAge),
    plan,
  );
  return yield* prepareExecutionCandidate(combined, {
    childMaterials: children.map((child) => child.materials),
    agentOutputOperations: children.flatMap((child) => child.agentOutputOperations),
  });
});

const prepareDeprecatedMigration = Effect.fn("MigrateDeprecated.prepare")(function* (fqn: string) {
  const { deprecation, sourceName, existing } = yield* inspect(fqn);
  if (deprecation.reason === "unmaintained" || deprecation.reason === "other") {
    return yield* installRefused({
      category: "validation",
      detail: `${fqn} is deprecated as ${deprecation.reason}; review the publisher notes and choose a successor manually`,
    });
  }
  const replacement = successor(deprecation);
  if (deprecation.reason === "superseded" && replacement === undefined) {
    return yield* installRefused({
      category: "conflict",
      detail: `${fqn} cannot be migrated because its replacement is unavailable or concealed`,
    });
  }
  const change = {
    source: fqn,
    sourceName,
    ...(replacement === undefined || existing ? {} : { replacement }),
  };
  return {
    ...change,
    reason: deprecation.reason,
    execution: yield* preparePlan([{ ...change, existing }], {
      label: fqn,
      interactive: false,
      summary:
        replacement === undefined
          ? `Remove obsolete ${fqn}`
          : existing
            ? `Remove ${fqn}. ${replacement} is already installed.`
            : `Install ${replacement} and remove ${fqn}. Source-specific configuration is not copied.`,
    }),
  };
}, prepareWorkspaceRead("observations"));

const prepareBatch = Effect.fn("MigrateDeprecated.prepareBatch")(function* (
  rows: ReadonlyArray<MigrationRow>,
  choices: ReadonlyArray<MigrationAction> | undefined,
) {
  const changes: Change[] = [];
  const descriptions: string[] = [];
  for (const [index, row] of rows.entries()) {
    const action = choices === undefined ? row.recommended : choices[index];
    if (action === undefined || !row.actions.includes(action)) {
      return yield* installRefused({
        category: "validation",
        detail: `Invalid migration choice for ${row.source}`,
      });
    }
    if (action === "keep") {
      descriptions.push(`Keep ${row.source} (${row.restriction ?? row.reason})`);
      continue;
    }
    const { source } = row;
    const { deprecation, sourceName, enabled, existing } = yield* inspect(source);
    const installedReplacement = existing !== undefined;
    const replacement = successor(deprecation);
    if (
      JSON.stringify(deprecation) !== JSON.stringify(row.guidance) ||
      installedReplacement !== row.installedReplacement ||
      replacement !== row.replacement ||
      (action === "replace" && (!enabled || !replacement)) ||
      (choices === undefined &&
        action === "remove" &&
        deprecation.reason !== "obsolete" &&
        !installedReplacement)
    ) {
      return yield* installRefused({
        category: "conflict",
        detail: `Migration guidance changed for ${source}. Review again.`,
      });
    }
    if (action === "replace" && replacement !== undefined) {
      descriptions.push(`Replace ${source} with ${replacement}`);
      changes.push({ source, replacement, sourceName });
    } else {
      descriptions.push(
        installedReplacement
          ? `Remove ${source}. ${replacement} is already installed`
          : `Remove ${source}`,
      );
      changes.push({ source, sourceName, existing });
    }
  }
  const replacements = changes.filter((change) => change.replacement !== undefined).length;
  const counts = [
    [replacements, "replace"],
    [changes.length - replacements, "remove"],
    [rows.length - changes.length, "keep"],
  ] as const;
  const summary =
    rows.length === 0
      ? "No deprecated extensions found"
      : rows.length === 1
        ? descriptions.join("")
        : `${counts
            .filter(([n]) => n > 0)
            .map(([n, action]) => `${String(n)} to ${action}`)
            .join(", ")}. ${descriptions.join(". ")}`;
  if (changes.length === 0) return { summary };
  return {
    summary,
    execution: yield* preparePlan(changes, {
      label: "deprecated extensions",
      interactive: choices !== undefined,
      summary:
        summary + (replacements > 0 ? ". Source-specific configuration is not copied." : "."),
    }),
  };
}, prepareWorkspaceRead("observations"));

/**
 * Review notices against the current workspace, or prepare one migration by name.
 * Batch preparation checks the selected actions against each row and revalidates
 * changed extensions. Pass undefined to use the recommendations. Invalid or stale
 * choices fail before writing. Preview or apply the combined changes as one operation.
 *
 * @example
 * ```ts
 * import { MigrateDeprecated } from "@agentxm/workspace-features/lifecycle"
 * const plan = MigrateDeprecated.prepare("@owner/skills/review")
 * ```
 */
export const MigrateDeprecated = {
  review,
  prepareBatch,
  prepare: prepareDeprecatedMigration,
  previewOrApply: (
    candidate: { readonly execution: Effect.Success<ReturnType<typeof preparePlan>> },
    execution: PlanExecution,
  ) => resolveExecutionCandidate(candidate.execution, execution),
} as const;
