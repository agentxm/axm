/** Lifecycle records projected once from the typed workspace subject cells. */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import type { InstallRootInventory } from "../workspace/install-root.js";
import type { DesiredStateGraph } from "../workspace/desired-state-graph.js";
import { packMemberBindings } from "../workspace/desired-pack-members.js";
import type { RecordsRead } from "../workspace/read-contracts.js";
import type { WorkspaceLayout } from "../workspace/layout.js";
import type { LockfileReadError } from "../desired/lockfile/errors.js";
import type { SettingsReadError } from "../desired/settings/errors.js";
import type { ActualHook } from "./extensions/hook.js";
import type { ActualKnowledgeBundle } from "./extensions/knowledge.js";
import type { ActualMcpServer } from "./extensions/mcp-server.js";
import type { ActualPack } from "./extensions/pack.js";
import type { PackMemberBinding } from "./extensions/projection.js";
import type { ActualRule } from "./extensions/rule.js";
import type { ActualSkill } from "./extensions/skill.js";
import type { ActualSubagent } from "./extensions/subagent.js";
import { aggregateWorkspaceRecords, type WorkspaceRecordRow } from "./records.js";
import type { WorkspaceReadModel } from "./service.js";
import type { ActivationState, ExtensionKey } from "./types.js";

type ActualObservation =
  | ActualSkill
  | ActualMcpServer
  | ActualSubagent
  | ActualRule
  | ActualHook
  | ActualKnowledgeBundle
  | ActualPack;
interface InstalledFact {
  readonly key: ExtensionKey;
  readonly installationOrigin:
    | {
        readonly _tag: "direct";
        readonly declared: { readonly entry: { readonly source?: string | undefined } };
      }
    | { readonly _tag: "pack-member" };
  readonly activation: ActivationState;
  readonly actual: ReadonlyArray<ActualObservation>;
}
interface UnmanagedFact {
  readonly key: ExtensionKey;
  readonly actual: ActualObservation;
}
interface SubjectCells {
  readonly installed: Effect.Effect<
    ReadonlyArray<InstalledFact>,
    SettingsReadError | LockfileReadError
  >;
  readonly packMemberRows: (
    bindings: ReadonlyArray<PackMemberBinding>,
  ) => Effect.Effect<ReadonlyArray<InstalledFact>, SettingsReadError | LockfileReadError>;
  readonly unmanaged: Effect.Effect<
    ReadonlyArray<UnmanagedFact>,
    SettingsReadError | LockfileReadError
  >;
}

const subjectCells = (
  scoped: WorkspaceReadModel,
  type: Exclude<InstallableExtensionType, "mcp-server">,
): SubjectCells => {
  switch (type) {
    case "skill":
      return scoped.skills;
    case "subagent":
      return scoped.subagents;
    case "rule":
      return scoped.rules;
    case "hook":
      return scoped.hooks;
    case "knowledge":
      return scoped.knowledge;
    case "pack":
      return { ...scoped.packs, packMemberRows: () => Effect.succeed([]) };
  }
};

const observations = (
  actuals: ReadonlyArray<ActualObservation>,
  relative: (absolute: string) => string,
  configured: ReadonlyArray<string>,
) => {
  const sharedMcpLocations = actuals.flatMap((actual) => {
    if (!("sharedLocation" in actual) || actual.sharedLocation === undefined) return [];
    const unit = actual.sharedLocation;
    return [
      {
        ...unit,
        configuredConsumers: unit.potentialReaders.filter((agent) => configured.includes(agent)),
        potentialReaders: unit.potentialReaders.filter((agent) => !configured.includes(agent)),
      },
    ];
  });
  return {
    ...(sharedMcpLocations.length === 0 ? {} : { sharedMcpLocations }),
    observedAgents: actuals.flatMap((actual) =>
      "agentId" in actual.origin ? [actual.origin.agentId] : [],
    ),
    origins: actuals.map((actual) => actual.origin._tag),
    paths: actuals.flatMap((actual) => {
      const path =
        actual.packageRoot ??
        actual.contentRoot ??
        ("configFile" in actual ? actual.configFile : undefined);
      return path === undefined || path === null ? [] : [relative(path)];
    }),
  };
};

const unexplainedLifecycle = (
  layout: Option.Option<WorkspaceLayout>,
  key: ExtensionKey,
  actual: ActualObservation,
  installRoot: InstallRootInventory,
  isWithin: (root: string, target: string) => boolean,
): Option.Option<"leftover" | "undeclared" | "unmanaged"> => {
  if (Option.isNone(layout)) return Option.some("unmanaged");
  const packageLocation = actual.packageRoot ?? actual.contentRoot;
  if (packageLocation === undefined || packageLocation === null) return Option.some("unmanaged");
  // Retained package resources and inactive siblings are package contents,
  // not independently installed extensions.
  const containing = installRoot.packages.find((candidate) =>
    isWithin(candidate.path, packageLocation),
  );
  if (containing !== undefined) return containing.reached ? Option.none() : Option.some("leftover");
  switch (actual.origin._tag) {
    case "canonical-axm-skill":
    case "canonical-axm-mcp-server":
    case "canonical-axm-subagent":
    case "canonical-axm-rule":
    case "canonical-axm-hook":
    case "canonical-axm-knowledge":
    case "canonical-axm-pack": {
      if (
        layout.value.scope === "project" &&
        isWithin(layout.value.authoredRoot(key.type), packageLocation)
      ) {
        return Option.some("undeclared");
      }
      return Option.some("unmanaged");
    }
    default:
      return Option.some("unmanaged");
  }
};

/** Project one extension family's rows, with one record per scope/type/name. */
export const projectWorkspaceRecords = (
  scoped: WorkspaceReadModel,
  type: InstallableExtensionType,
  deps: {
    readonly graph: DesiredStateGraph;
    readonly expectedPaths?: ReadonlyMap<string, string>;
    readonly installRoot: RecordsRead<InstallRootInventory>;
    readonly configuredAgents: ReadonlyArray<string>;
    readonly relative: (absolute: string) => string;
    readonly isWithin: (root: string, target: string) => boolean;
  },
): RecordsRead<ReadonlyArray<WorkspaceRecordRow>> =>
  Effect.gen(function* () {
    const { installed, unmanaged } = yield* type === "mcp-server"
      ? scoped.mcpServers.connections(deps.graph)
      : Effect.gen(function* () {
          const subject = subjectCells(scoped, type);
          const direct = yield* subject.installed;
          const members = yield* subject.packMemberRows(
            packMemberBindings(deps.graph, scoped.scope, type),
          );
          const memberNames = new Set(members.map((row) => row.key.name));
          return {
            installed: [...direct, ...members],
            unmanaged: (yield* subject.unmanaged).filter((row) => !memberNames.has(row.key.name)),
          };
        });
    const candidates: Array<WorkspaceRecordRow> = [];
    for (const row of installed) {
      const observed = observations(row.actual, deps.relative, deps.configuredAgents);
      const directOrigin = row.installationOrigin._tag === "direct";
      const source = directOrigin ? row.installationOrigin.declared.entry.source : undefined;
      candidates.push({
        scope: row.key.scope,
        type,
        name: row.key.name,
        management: directOrigin ? "configured" : "implicit",
        enabled: row.activation === "enabled",
        installed: row.actual.length > 0,
        ...observed,
        configuredAgents: deps.configuredAgents,
        ...(source === undefined ? {} : { source }),
      });
    }
    for (const row of unmanaged) {
      const lifecycle = unexplainedLifecycle(
        scoped.layout,
        row.key,
        row.actual,
        yield* deps.installRoot,
        deps.isWithin,
      );
      if (Option.isNone(lifecycle)) continue;
      const observed = observations([row.actual], deps.relative, deps.configuredAgents);
      candidates.push({
        scope: row.key.scope,
        type,
        name: row.key.name,
        management: lifecycle.value,
        enabled: null,
        installed: true,
        ...observed,
        configuredAgents: [],
      });
    }
    const diagnostics = yield* scoped.diagnostics;
    return aggregateWorkspaceRecords(candidates).map((row) => {
      const expected = deps.expectedPaths?.get(`${type}:${row.name}`);
      const warnings = diagnostics.filter(
        (warning) =>
          (warning.code === "scanner-io" || warning.code === "scanner-parse") &&
          (warning.path === undefined ||
            (expected !== undefined &&
              (deps.isWithin(expected, warning.path) || deps.isWithin(warning.path, expected)))),
      );
      return warnings.length === 0
        ? row
        : {
            ...row,
            installed: row.installed === true ? true : null,
            observationDiagnostics: warnings.map(({ message, path, code }) => ({
              message,
              ...(path === undefined ? {} : { path }),
              ...(code === undefined ? {} : { code }),
            })),
          };
    });
  });
