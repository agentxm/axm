/** Final owner readback for native units a closure claims to realize or retain. */
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import {
  combineNativeLocationOutcomes,
  isNativeMutation,
  nativeUnitKey,
  type NativeLocationOutcome,
} from "../locations/index.js";
import {
  ConfiguredAgentOutcomesProvider,
  DesiredStateReader,
  SettingsReader,
  WorkspaceLocation,
  WorkspaceRecords,
  workspaceReadPhaseFor,
  resolveConfiguredExtensionObservations,
  type ProjectionRowChange,
  type ExtensionTarget,
  type DesiredStateGraph,
} from "../workspace-state/index.js";
import {
  captureNativeRetentionWitnesses,
  validateNativeRetentionWitnesses,
  type NativeRetentionWitness,
  observeInstructionProjection,
  readInstructionRows,
  resolveInstructionsConfig,
} from "../projection/index.js";
import { syncRefused } from "./errors.js";
import { OperationRefused } from "../operations/index.js";

const observeNativeOutputs = (
  subjects?: ReadonlyArray<Pick<ExtensionTarget, "type" | "name">>,
  configuredAgents?: ReadonlyArray<string>,
  desiredGraph?: DesiredStateGraph,
) =>
  Effect.gen(function* () {
    const provider = yield* ConfiguredAgentOutcomesProvider;
    const settings = yield* SettingsReader;
    const location = yield* WorkspaceLocation;
    const records = yield* WorkspaceRecords;
    const graph = desiredGraph ?? (yield* DesiredStateReader.graph);
    const agentIds = configuredAgents ?? (yield* settings.configuredAgents);
    const nodes = graph.nodes.filter(
      (node) =>
        (node.enabled || node.type === "mcp-server") &&
        node.type !== "pack" &&
        (subjects === undefined ||
          subjects.some((subject) => subject.type === node.type && subject.name === node.name)),
    );
    const phase = yield* workspaceReadPhaseFor(location);
    const observed: NativeLocationOutcome[] = [];
    const retainedRows: ProjectionRowChange[] = [];
    for (const type of new Set(nodes.map((node) => node.type))) {
      const names = nodes.filter((node) => node.type === type).map((node) => node.name);
      const rows = (yield* Effect.forEach(names, (name) =>
        records.installation(type, name),
      )).filter((row) => row !== undefined);
      if (rows.some((row) => row.installed === null))
        return yield* syncRefused({
          category: "conflict",
          detail: `Cannot verify installation presence for ${type}`,
        });
      const observations = yield* resolveConfiguredExtensionObservations(provider, {
        desiredGraph: graph,
        ...(phase === undefined ? {} : { readers: phase.readers }),
        type,
        state: "current",
        scope: location.scope,
        agentIds,
        rows: rows.map((row) => ({
          name: row.name,
          targetState: "enabled",
          installed: row.installed === true,
          paths: row.paths,
          ...(row.observedAgents === undefined ? {} : { observedAgentIds: row.observedAgents }),
        })),
      });
      for (const [name, facts] of observations) {
        if (
          subjects !== undefined &&
          facts.agentOutcomes.some(
            (outcome) => outcome.reasonCode === "native-observation-unavailable",
          )
        )
          return yield* syncRefused({
            category: "conflict",
            detail: `Cannot verify native outputs for ${type} ${name}`,
          });
        observed.push(...facts.nativeLocations);
        retainedRows.push(...(facts.retainedRows ?? []));
      }
    }
    return { units: observed, retainedRows };
  });

/** Capture required existing units before mutation; foreign optional entries are excluded. */
export const captureNativeOutputRequirements = (
  subjects: ReadonlyArray<Pick<ExtensionTarget, "type" | "name">>,
  options?: {
    readonly configuredAgents?: ReadonlyArray<string>;
    readonly planned?: ReadonlyArray<NativeLocationOutcome>;
    readonly desiredGraph?: DesiredStateGraph;
  },
) =>
  Effect.gen(function* () {
    const { units, retainedRows } = yield* observeNativeOutputs(
      subjects,
      options?.configuredAgents,
      options?.desiredGraph,
    );
    if (options?.configuredAgents !== undefined) {
      const settings = yield* SettingsReader;
      const location = yield* WorkspaceLocation;
      const config = yield* settings.instructionsConfig;
      if (Option.isSome(config) && config.value !== false) {
        const instructions = yield* observeInstructionProjection({
          workspaceRoot: location.baseDir,
          scope: location.scope,
          nativeDirectoryInputs: location.nativeDirectoryInputs,
          configuredAgents: options.configuredAgents,
          config: resolveInstructionsConfig(config.value),
          rows: yield* readInstructionRows,
        });
        units.push(...instructions.nativeLocations);
      }
    }
    const mutations = (options?.planned ?? []).filter(isNativeMutation);
    const changedKeys = new Set(mutations.map(nativeUnitKey));
    // An intentional alias retirement changes a route to a retained region,
    // not the region's bytes. Exclude only explicitly planned entry routes.
    const changedRoutes = new Set(
      mutations
        .filter((unit) => unit.address.kind === "entry")
        .flatMap((unit) => [unit.address.path, ...unit.aliases]),
    );
    const required = units.flatMap((unit): NativeLocationOutcome[] => {
      const configuredConsumers =
        options?.configuredAgents === undefined
          ? unit.configuredConsumers
          : unit.configuredConsumers.filter((agent) => options.configuredAgents?.includes(agent));
      const requiredPolicy = unit.policyReasons.some(
        (reason) => reason !== "instruction-propagation",
      );
      if (
        (unit.ownership !== "owned" && unit.ownership !== "declared") ||
        changedKeys.has(nativeUnitKey(unit)) ||
        (configuredConsumers.length === 0 && !requiredPolicy)
      )
        return [];
      return [
        {
          ...unit,
          configuredConsumers,
          aliases: unit.aliases.filter((alias) => !changedRoutes.has(alias)),
        },
      ];
    });
    return { required, retainedRows };
  });

/** Capture existing outputs when only their custody, not membership, is changing. */
export const captureRequiredNativeOutputs = (
  ...args: Parameters<typeof captureNativeOutputRequirements>
) => Effect.map(captureNativeOutputRequirements(...args), ({ required }) => required);

/** Run inside the transition before its first write, then carry this evidence to validation. */
export const captureNativeOutputRetention = (expected: ReadonlyArray<NativeLocationOutcome>) =>
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    return yield* captureNativeRetentionWitnesses(combineNativeLocationOutcomes(expected), {
      workspaceRoot: location.baseDir,
      nativeDirectoryInputs: location.nativeDirectoryInputs,
    });
  }).pipe(
    Effect.mapError((cause) =>
      syncRefused({
        category: "conflict",
        detail: "Cannot capture retained native content before reconciliation",
        cause,
      }),
    ),
  );

/**
 * Read back the closure's native outputs after its last write. Witness and
 * output observations share one fresh read phase; with neither retained
 * witnesses nor required units, nothing is read.
 */
export const validateNativeOutputPostconditions = (
  evidence: ReadonlyArray<NativeLocationOutcome>,
  expected: ReadonlyArray<NativeLocationOutcome> = [],
  retained: ReadonlyArray<NativeRetentionWitness> = [],
  subjects?: ReadonlyArray<Pick<ExtensionTarget, "type" | "name">>,
  desiredGraph?: DesiredStateGraph,
) =>
  Effect.gen(function* () {
    const retired = new Set(expected.filter((unit) => unit.state === "removed").map(nativeUnitKey));
    const required = [...expected, ...evidence].filter(
      (unit) =>
        !retired.has(nativeUnitKey(unit)) &&
        unit.state !== "removed" &&
        unit.state !== "retained" &&
        (unit.ownership === "owned" ||
          unit.ownership === "declared" ||
          unit.state === "created" ||
          unit.state === "updated") &&
        (unit.configuredConsumers.length > 0 || unit.policyReasons.length > 0),
    );
    if (retained.length === 0 && required.length === 0) return;
    if (retained.length > 0) {
      const location = yield* WorkspaceLocation;
      yield* validateNativeRetentionWitnesses(retained, {
        workspaceRoot: location.baseDir,
        nativeDirectoryInputs: location.nativeDirectoryInputs,
      });
    }
    if (required.length === 0) return;
    const { units: observed } = yield* observeNativeOutputs(subjects, undefined, desiredGraph).pipe(
      Effect.withSpan("axm.verify.required-native-outputs"),
    );
    if (required.some((unit) => unit.policyReasons.includes("instruction-propagation"))) {
      const settings = yield* SettingsReader;
      const location = yield* WorkspaceLocation;
      const agentIds = yield* settings.configuredAgents;
      const config = yield* settings.instructionsConfig;
      if (Option.isSome(config) && config.value !== false) {
        const instructions = yield* observeInstructionProjection({
          workspaceRoot: location.baseDir,
          scope: location.scope,
          nativeDirectoryInputs: location.nativeDirectoryInputs,
          configuredAgents: agentIds,
          config: resolveInstructionsConfig(config.value),
          rows: yield* readInstructionRows,
        });
        observed.push(...instructions.nativeLocations);
      }
    }
    const current = new Map(observed.map((unit) => [nativeUnitKey(unit), unit]));
    for (const expected of required) {
      const actual = current.get(nativeUnitKey(expected));
      if (
        (actual?.ownership !== "owned" && actual?.ownership !== "declared") ||
        actual.state !== "unchanged"
      )
        return yield* syncRefused({
          category: "conflict",
          detail: `Required native output does not match desired content after reconciliation: ${expected.address.path}`,
        });
    }
  }).pipe(
    Effect.mapError((cause) =>
      cause instanceof OperationRefused
        ? cause
        : syncRefused({
            category: "conflict",
            detail: "Cannot verify final native output postconditions",
            cause,
          }),
    ),
  );
