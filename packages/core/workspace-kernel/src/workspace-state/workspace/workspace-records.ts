/** Inventory and lifecycle rows for the selected workspace scope. */
import { makeWorkspaceObservation } from "../../operations/index.js";
import { canonicalSubjectIsInstalled } from "./observed-installed.js";
import type {
  DesiredStateEvaluation,
  RecordsRead,
  WorkspaceRecordsService,
} from "./read-contracts.js";
export type { WorkspaceRecordsService } from "./read-contracts.js";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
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
import type { WorkspaceStateReadFailure } from "./contracts.js";
import { packMemberBindings } from "./desired-pack-members.js";
import { DesiredStateReader, type DesiredStateReaderService } from "./desired-state-reader.js";
import { observeInstallRoot } from "./install-root.js";
import type { WorkspaceReadModel } from "../observed/service.js";
import { canonicalPathForAcceptedExtension } from "./canonical-observation.js";
import { acceptedRowKey } from "./accepted-reachability.js";
import { lockEntries, settingsEntries } from "./entry-accessors.js";
import type { Warning } from "../observed/diagnostics.js";
import { WorkspaceLocation, type WorkspaceLocationService } from "./location.js";
import { projectExtensionInventory } from "../observed/extensions/inventory.js";
import { projectWorkspaceRecords } from "../observed/record-projection.js";
import type { WorkspaceRecordRow } from "../observed/records.js";
import { inspectExtensionInventory } from "./inventory-inspection.js";
import {
  ConfiguredAgentOutcomesProvider,
  type WorkspaceReadViewReaders,
} from "./configured-agent-outcomes-provider.js";
import { readModelFor } from "./state-cells.js";

export class WorkspaceRecords extends Context.Service<WorkspaceRecords, WorkspaceRecordsService>()(
  "@agentxm/workspace-kernel/workspace-state/workspace/workspace-records/WorkspaceRecords",
) {}

export const makeWorkspaceRecords = (
  location: WorkspaceLocationService,
  desiredState: DesiredStateReaderService,
  view?: {
    readonly model: RecordsRead<WorkspaceReadModel>;
    readonly readers: WorkspaceReadViewReaders;
  },
): WorkspaceRecordsService => {
  // The canonical paths, installed roots and subject model describe the selected
  // workspace. Its native outcome provider is consulted independently on detailed demand.
  type Selection = {
    readonly evaluation: DesiredStateEvaluation;
    readonly unconfigured?: string | undefined;
  };
  const loadInputs = (selected?: Selection) =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const evaluation = selected?.evaluation ?? (yield* desiredState.evaluate());
      const unconfigured = selected?.unconfigured;
      const graph = evaluation.graph;
      const layout = yield* Ref.get(location.layout);
      const accepted =
        view === undefined
          ? freezeWorkspaceValue(evaluation.inputs.acceptedResolutions)
          : yield* view.readers.locks.lockfile;
      const expectedPaths = new Map<string, string>();
      for (const node of graph.nodes) {
        const key = acceptedRowKey(node);
        const entry = Option.isNone(key)
          ? undefined
          : Option.getOrUndefined(lockEntries[node.type].entry(accepted, key.value));
        const expected = canonicalPathForAcceptedExtension(path, layout, node, entry);
        if (expected !== undefined) expectedPaths.set(`${node.type}:${node.name}`, expected);
      }
      // Only an unexplained occurrence or an unconfigured lookup needs package
      // ownership. Share one walk of this selection across those consumers.
      const installRoot = yield* Effect.cached(
        observeInstallRoot({
          layout,
          graph,
          locks: { lockfile: Effect.succeed(accepted) },
        }),
      );
      const model = yield* unconfigured === undefined
        ? (view?.model ?? readModelFor(location, location.scope))
        : readModelFor(location, location.scope, undefined, {
            name: unconfigured,
            // A terminal "src" can denote the content folder of the parent package.
            excludedPackages: new Set(
              (yield* installRoot).packages
                .filter((entry) => entry.reached && path.basename(entry.path) !== "src")
                .map((entry) => entry.path),
            ),
          });
      const settings = Option.getOrElse(yield* model.state.settings, createDefaultSettings);
      const configuredAgents = settings.agents ?? [];
      return { path, graph, expectedPaths, installRoot, model, configuredAgents };
    });
  type Inputs = Effect.Success<ReturnType<typeof loadInputs>>;
  const observeInputs = makeWorkspaceObservation<
    Inputs,
    Effect.Error<ReturnType<typeof loadInputs>>,
    string | undefined
  >();
  const observeRows = makeWorkspaceObservation<
    ReadonlyArray<WorkspaceRecordRow>,
    WorkspaceStateReadFailure,
    string
  >();
  const withScoped = <A>(
    use: (facts: {
      readonly configuredAgents: ReadonlyArray<string>;
      readonly diagnostics: Effect.Effect<ReadonlyArray<Warning>>;
      readonly project: (
        type: InstallableExtensionType,
      ) => RecordsRead<ReadonlyArray<WorkspaceRecordRow>>;
    }) => RecordsRead<A>,
    selected?: Selection,
  ): RecordsRead<A> =>
    Effect.gen(function* () {
      const { path, graph, expectedPaths, installRoot, model, configuredAgents } = yield* view ===
      undefined
        ? loadInputs(selected)
        : observeInputs(selected?.unconfigured, loadInputs(selected));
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
          : observeRows(
              selected?.unconfigured === undefined ? type : `${type}:${selected.unconfigured}`,
              load,
            ).pipe(Effect.map((rows) => structuredClone(rows)));
      };
      return yield* use({ configuredAgents, diagnostics: model.diagnostics, project });
    });

  const inventoryFor = (rows: ReadonlyArray<WorkspaceRecordRow>, agents?: ReadonlyArray<string>) =>
    projectExtensionInventory(rows, {
      outcomes: () => [],
      ...(agents === undefined ? {} : { agents }),
    });

  const rows = (type: InstallableExtensionType, selected?: Selection) =>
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
          if (yield* canonicalSubjectIsInstalled(root, type, name, accepted))
            return { name, installed: true, paths: [path.relative(location.baseDir, root)] };
        }
      }
      // Reached packages cannot supply an unmanaged occurrence. A native
      // entry contributes its own observed name, independently of ownership.
      const unconfigured =
        node === undefined &&
        settingsEntries[type].entry(evaluation.inputs.settings, name)._tag === "None";
      return (yield* rows(type, {
        evaluation,
        unconfigured: unconfigured ? name : undefined,
      })).find((row) => row.name === name);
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
          const items = (yield* Effect.forEach(types, project))
            .flat()
            .sort((left, right) =>
              left.type === right.type
                ? left.name.localeCompare(right.name)
                : left.type.localeCompare(right.type),
            );
          const warnings = yield* diagnostics;
          return {
            ...inventoryFor(items),
            ...(warnings.length === 0 ? {} : { observationDiagnostics: warnings }),
          };
        }),
      ),
  };
};

export const WorkspaceRecordsLive: Layer.Layer<
  WorkspaceRecords,
  never,
  WorkspaceLocation | DesiredStateReader
> = Layer.effect(
  WorkspaceRecords,
  Effect.gen(function* () {
    return makeWorkspaceRecords(yield* WorkspaceLocation, yield* DesiredStateReader);
  }),
);
