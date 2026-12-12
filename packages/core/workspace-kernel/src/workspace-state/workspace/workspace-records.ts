/** Inventory and lifecycle rows for the selected workspace scope. */
import { makeWorkspaceObservation } from "../../operations/index.js";
import { canonicalSubjectIsInstalled } from "./observed-installed.js";
import type { WorkspaceRecordsService } from "./read-contracts.js";
export type { WorkspaceRecordsService } from "./read-contracts.js";
import * as ServiceMap from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import { isLexicallyWithin } from "@agentxm/host-primitives";
import {
  installableExtensionTypes,
  type InstallableExtensionType,
} from "@agentxm/extension-model/unstable/extensions/installable-types";
import { freezeWorkspaceValue } from "../desired/freeze-value.js";
import { createDefaultSettings } from "../desired/settings/settings.js";
import type { LockfileReadError } from "../desired/lockfile/errors.js";
import type { SettingsReadError } from "../desired/settings/errors.js";
import type { WorkspaceStateReadFailure } from "./contracts.js";
import { packMemberBindings } from "./desired-pack-members.js";
import type { DesiredStateEvaluation } from "./read-contracts.js";
import { DesiredStateReader, type DesiredStateReaderService } from "./desired-state-reader.js";
import { observeInstallRoot, type InstallRootInventory } from "./install-root.js";
import type { WorkspaceReadModel } from "../observed/service.js";
import { canonicalPathForAcceptedExtension } from "./canonical-observation.js";
import { acceptedRowKey } from "./accepted-reachability.js";
import { lockEntries } from "./entry-accessors.js";
import type { Warning } from "../observed/diagnostics.js";
import { WorkspaceLocation, type WorkspaceLocationService } from "./location.js";
import { LockfileReader, type LockfileReaderService } from "./lockfile-reader.js";
import {
  countExtensionInventory,
  projectExtensionInventory,
} from "../observed/extensions/inventory.js";
import { projectWorkspaceRecords } from "../observed/record-projection.js";
import type { WorkspaceRecordRow } from "../observed/records.js";
import { inspectExtensionInventory } from "./inventory-inspection.js";
import {
  ConfiguredAgentOutcomesProvider,
  type WorkspaceReadViewReaders,
} from "./configured-agent-outcomes-provider.js";
import { readScopedModel } from "./state-cells.js";

type Read<A> = Effect.Effect<A, WorkspaceStateReadFailure, FileSystem.FileSystem | Path.Path>;

export class WorkspaceRecords extends ServiceMap.Service<
  WorkspaceRecords,
  WorkspaceRecordsService
>()("@agentxm/workspace-kernel/workspace-state/WorkspaceRecords") {}

export const makeWorkspaceRecords = (
  location: WorkspaceLocationService,
  desiredState: DesiredStateReaderService,
  locks: Pick<LockfileReaderService, "lockfile">,
  view?: {
    readonly model: Read<WorkspaceReadModel>;
    readonly installRoot: Read<InstallRootInventory>;
    readonly readers: WorkspaceReadViewReaders;
  },
): WorkspaceRecordsService => {
  // The canonical paths, installed roots and subject model describe the selected
  // workspace. Its native outcome provider is consulted independently on detailed demand.
  const loadInputs = (selected?: DesiredStateEvaluation) =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const evaluation = selected ?? (yield* desiredState.evaluate());
      const graph = evaluation.graph;
      const layout = yield* Ref.get(location.layout);
      const accepted =
        view === undefined
          ? freezeWorkspaceValue(evaluation.inputs.acceptedResolutions)
          : yield* locks.lockfile;
      const expectedPaths = new Map<string, string>();
      for (const node of graph.nodes) {
        const key = acceptedRowKey(node);
        const entry = Option.isNone(key)
          ? undefined
          : Option.getOrUndefined(lockEntries[node.type].entry(accepted, key.value));
        const expected = canonicalPathForAcceptedExtension(path, layout, node, entry);
        if (expected !== undefined) expectedPaths.set(`${node.type}:${node.name}`, expected);
      }
      const installRoot = yield* (
        view?.installRoot ??
        observeInstallRoot({
          layout,
          graph,
          locks: { lockfile: Effect.succeed(accepted) },
        })
      );
      const model = yield* (
        view?.model ?? readScopedModel(location, location.runtimeDir, Effect.succeed)
      );
      const settings = Option.getOrElse(yield* model.state.settings, createDefaultSettings);
      const configuredAgents = settings.agents ?? [];
      return { path, graph, expectedPaths, installRoot, model, configuredAgents };
    });
  type Inputs = Effect.Success<ReturnType<typeof loadInputs>>;
  const observeInputs = makeWorkspaceObservation<
    Inputs,
    Effect.Error<ReturnType<typeof loadInputs>>,
    WorkspaceLocationService
  >();
  const observeRows = makeWorkspaceObservation<
    ReadonlyArray<WorkspaceRecordRow>,
    SettingsReadError | LockfileReadError,
    InstallableExtensionType
  >();
  const withScoped = <A>(
    use: (facts: {
      readonly configuredAgents: ReadonlyArray<string>;
      readonly diagnostics: Effect.Effect<ReadonlyArray<Warning>>;
      readonly project: (
        type: InstallableExtensionType,
      ) => Effect.Effect<ReadonlyArray<WorkspaceRecordRow>, SettingsReadError | LockfileReadError>;
    }) => Effect.Effect<A, SettingsReadError | LockfileReadError>,
    selected?: DesiredStateEvaluation,
  ): Read<A> =>
    Effect.gen(function* () {
      const { path, graph, expectedPaths, installRoot, model, configuredAgents } = yield* view ===
      undefined
        ? loadInputs(selected)
        : observeInputs(location, loadInputs(selected));
      const project = (type: InstallableExtensionType) => {
        const load = Effect.suspend(() =>
          projectWorkspaceRecords(model, type, {
            bindings: packMemberBindings(graph, location.scope, type),
            expectedPaths,
            installRoot,
            configuredAgents,
            relative: (absolute) => path.relative(location.baseDir, absolute),
            isWithin: (root, target) => isLexicallyWithin(path, root, target),
          }),
        );
        return view === undefined
          ? load
          : observeRows(type, load).pipe(Effect.map((rows) => structuredClone(rows)));
      };
      return yield* use({ configuredAgents, diagnostics: model.diagnostics, project });
    });

  const inventoryFor = (rows: ReadonlyArray<WorkspaceRecordRow>, agents?: ReadonlyArray<string>) =>
    projectExtensionInventory(rows, {
      outcomes: () => [],
      ...(agents === undefined ? {} : { agents }),
    });

  const rows = (type: InstallableExtensionType, selected?: DesiredStateEvaluation) =>
    withScoped(({ project }) => project(type), selected);
  const installation: WorkspaceRecordsService["installation"] = (type, name) =>
    Effect.gen(function* () {
      const evaluation = yield* desiredState.evaluate();
      const node = evaluation.graph.nodes.find(
        (candidate) => candidate.type === type && candidate.name === name,
      );
      if (node?.source !== undefined) {
        const path = yield* Path.Path;
        const layout = yield* Ref.get(location.layout);
        const key = acceptedRowKey(node);
        const accepted = Option.isNone(key)
          ? undefined
          : Option.getOrUndefined(
              lockEntries[type].entry(evaluation.inputs.acceptedResolutions, key.value),
            );
        const root = canonicalPathForAcceptedExtension(path, layout, node, accepted);
        if (root !== undefined) {
          // The same name, kind and content directory that produce a canonical scanner row.
          // A lock row alone says nothing about whether the directory is still there.
          if (yield* canonicalSubjectIsInstalled(root, type, name))
            return { name, installed: true, paths: [path.relative(location.baseDir, root)] };
        }
      }
      // A different physical route, a native-only entry or an unreadable directory
      // requires the inventory's scanner diagnostics and attribution.
      return (yield* rows(type, evaluation)).find((row) => row.name === name);
    });

  return {
    rows,
    installation,
    getExtensionInventory: (type, options) =>
      withScoped(({ project, diagnostics, configuredAgents }) =>
        Effect.gen(function* () {
          const base = inventoryFor(yield* project(type), options.agents);
          const inventory =
            options.details === true
              ? yield* inspectExtensionInventory(
                  base,
                  Option.getOrElse(
                    yield* Effect.serviceOption(ConfiguredAgentOutcomesProvider),
                    () => ({ byExtensionType: {} }),
                  ),
                  {
                    scope: location.scope,
                    agentIds: configuredAgents,
                    ...(view === undefined ? {} : { readers: view.readers }),
                  },
                )
              : base;
          const warnings = yield* diagnostics;
          return {
            ...inventory,
            ...(warnings.length === 0 ? {} : { observationDiagnostics: warnings }),
          };
        }),
      ),
    getInventory: (options) =>
      withScoped(({ project, diagnostics }) =>
        Effect.gen(function* () {
          const types =
            options.types === undefined || options.types.length === 0
              ? installableExtensionTypes
              : [...new Set(options.types)];
          const inventories = yield* Effect.forEach(types, (type) =>
            project(type).pipe(Effect.map((rows) => inventoryFor(rows))),
          );
          const items = inventories
            .flatMap((inventory) => inventory.items)
            .sort((left, right) =>
              left.type === right.type
                ? left.name.localeCompare(right.name)
                : left.type.localeCompare(right.type),
            );
          const warnings = yield* diagnostics;
          return {
            ...countExtensionInventory(items),
            ...(warnings.length === 0 ? {} : { observationDiagnostics: warnings }),
          };
        }),
      ),
  };
};

export const WorkspaceRecordsLive: Layer.Layer<
  WorkspaceRecords,
  never,
  WorkspaceLocation | DesiredStateReader | LockfileReader
> = Layer.effect(
  WorkspaceRecords,
  Effect.gen(function* () {
    return makeWorkspaceRecords(
      yield* WorkspaceLocation,
      yield* DesiredStateReader,
      yield* LockfileReader,
    );
  }),
);
