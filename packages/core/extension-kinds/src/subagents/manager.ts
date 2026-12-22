import { inspectMaterializedPackage } from "@agentxm/workspace-kernel/acquisition";
/** Subagent package acquisition and native implementation materialization. */
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import {
  fromFileLocation,
  isLexicallyWithin,
  readFileStringIfPresent,
} from "@agentxm/host-primitives";
import {
  selectSubagentImplementation,
  type DecodedSubagentPackage,
  type ParsedManifestSource,
} from "@agentxm/extension-content";
import type { SubagentExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/subagent";
import { agentById } from "@agentxm/extension-model/unstable/agent-capabilities";
import { isConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import {
  assertNativeMutationWithinRoots,
  combineNativeLocationOutcomes,
  nativeAuthorityRoots,
} from "@agentxm/workspace-kernel/locations";
import {
  AcceptedResolutionWriter,
  DesiredStateReader,
  LockfileReader,
  SettingsReader,
  observeWorkspaceSubagentPackage,
  WorkspaceLocation,
  workspaceReadPhaseFor,
  WorkspaceOperations,
  WorkspaceRecords,
  computeExtensionPathsForLayout,
  sanitizeName,
  type WalkedFileText,
  observePackageContentHash,
  acceptedCanonicalObservationCapturing,
  removableAcceptedCanonicalPath,
  type AcceptedCanonicalObservation,
  type ManagedOutputRowChange,
  type ManagedOutputPath,
  type RecordedManagedOutputRow,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  SubagentManager,
  type SubagentManagerService,
  type HashedMaterializationFacts,
  acceptedResolutionFor,
  acquireCanonicalForRef,
  verifyWorkspaceRefLocation,
  makeBaseManagerMembers,
  listMaterializableFromDisk,
} from "@agentxm/workspace-kernel/materialization";
import {
  CodingAgentRepository,
  captureSubagentOutputNames,
  prepareSubagentImplementation,
  decideOutputDeletion,
  ManagedOutputOverrides,
  REPLACE_UNRECORDED_FLAG,
  type ManagedOutputOverrideFlags,
  decideWholeFileWrite,
  wholeFileAction,
  extensionNameFromFilename,
  observeNamedSubagentOutputs,
  captureNativeArtifactLocations,
  nativeArtifactLocationOutcomes,
  projectionIsCurrent,
  managedOutputDigest,
  retainedOutputDetail,
  retiredNativeArtifactLocationOutcomes,
  subagentProjectionGeneration,
  subagentProvenance,
  scopeUnitPath,
  type AgentOutputObservation,
  applyProjectionPlansWithResults,
  planSingletonProjection,
} from "@agentxm/workspace-kernel/projection";
import {
  SubagentIoFailed,
  removeSubagentFiles,
  userScopeRefusal,
  writePreparedSubagentFile,
  type SubagentWriteDecision,
} from "@agentxm/workspace-kernel/agent-adapters";
import type { NativeLocationOutcome } from "@agentxm/workspace-kernel/locations";
import {
  acquiredDirectoryForRef,
  retireCanonicalDirectory,
} from "@agentxm/workspace-kernel/acquisition";
import { SourceHostProviders } from "@agentxm/workspace-kernel/sources";
import type {
  AgentOutputStatus,
  JobStepArtifactTarget,
} from "@agentxm/workspace-kernel/operations";
import { SubagentDefinitionInvalid, SubagentNativeConflict } from "./errors.js";
import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";

export const SubagentManagerLive = Layer.effect(
  SubagentManager,
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const operations = yield* WorkspaceOperations;
    const settings = yield* SettingsReader;
    const lockfile = yield* LockfileReader;
    const records = yield* WorkspaceRecords;
    const accepted = yield* AcceptedResolutionWriter;
    const sources = yield* SourceHostProviders;
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const agentRepo = yield* CodingAgentRepository;
    const baseDir = location.baseDir;
    const currentLayout = () => Ref.getUnsafe(location.layout);
    const nativeRoots = nativeAuthorityRoots(
      path,
      { workspaceRoot: baseDir, scope: location.scope },
      location.nativeDirectoryInputs,
    );
    const getCanonicalPaths = (ref: SubagentExtensionRef) =>
      computeExtensionPathsForLayout(
        path.join,
        currentLayout(),
        ref,
        "subagents",
        sanitizeName(ref.subagent.name),
      );
    const readPackage = (
      root: string,
      parsedManifest?: ParsedManifestSource,
      observed?: WalkedFileText,
    ) =>
      observeWorkspaceSubagentPackage(root, parsedManifest, observed).pipe(
        Effect.map((pkg) => ({ package: pkg, sourceRoot: root })),
        Effect.mapError(
          (cause) =>
            new SubagentDefinitionInvalid({
              detail: `Invalid Subagent extension at ${root}: ${cause.detail}`,
              cause,
            }),
        ),
      );
    type PreparedPackage = Effect.Success<ReturnType<typeof readPackage>>;
    // The source path feeds a generation recorded in a shared lockfile, so it
    // is POSIX on every platform.
    const provenance = (ref: SubagentExtensionRef) =>
      subagentProvenance(
        ref,
        path
          .relative(
            baseDir,
            path.join(getCanonicalPaths(ref).canonicalPath, manifestFilenameForType("subagent")),
          )
          .split(path.sep)
          .join("/"),
      );
    // Reading the rows decodes the lockfile, so a lockfile this CLI cannot
    // read refuses before any Subagent file is written or removed.
    const subagentRows = accepted.managedOutputRows("subagents");
    const preparedTargets = (
      ref: SubagentExtensionRef,
      pkg: PreparedPackage,
      configuredAgents?: ReadonlyArray<string>,
    ) =>
      Effect.gen(function* () {
        const agents = yield* configuredAgents === undefined
          ? agentRepo.getConfiguredAgents().pipe(Effect.provideService(SettingsReader, settings))
          : Effect.forEach(configuredAgents, (id) =>
              isConfigurableAgentId(id)
                ? agentRepo.get(id)
                : Effect.fail(
                    new SubagentDefinitionInvalid({ detail: `Unknown configured runtime: ${id}` }),
                  ),
            );
        return yield* Effect.forEach(agents, (agent) =>
          Effect.gen(function* () {
            const compiled = yield* prepareSubagentImplementation({
              ...pkg,
              agentId: agent.id,
              retainedRoot: getCanonicalPaths(ref).canonicalPath,
            });
            if (compiled._tag === "Unsupported" && compiled.resourceFailure !== undefined)
              return yield* new SubagentDefinitionInvalid({
                detail: `Cannot bind ${agent.id} Subagent resources: ${compiled.reason}`,
                cause: compiled.resourceFailure,
              });
            const directory = yield* agent.resolveEffectiveSubagentsDir({
              workspaceRoot: baseDir,
              scope: location.scope,
            });
            return { agent, compiled, directory };
          }),
        );
      });
    type PreparedTargets = Effect.Success<ReturnType<typeof preparedTargets>>;
    const outcomeForTarget = (
      ref: SubagentExtensionRef,
      target: PreparedTargets[number],
      state: "projected" | "current",
    ): AgentOutputStatus => {
      const common = {
        extensionType: "subagent" as const,
        name: ref.subagent.name,
        agentId: target.agent.id,
      };
      if (target.directory._tag === "disabled")
        return {
          ...common,
          outcome: "not-applicable",
          reasonCode: "subagent-placement-disabled",
          reason: target.directory.reason,
        };
      if (target.directory._tag === "misconfigured")
        return {
          ...common,
          outcome: "blocked",
          reasonCode: "subagent-placement-misconfigured",
          reason: target.directory.reason,
        };
      if (target.compiled._tag === "Unsupported")
        return {
          ...common,
          outcome: "unsupported",
          reasonCode: target.compiled.reasonCode,
          reason: target.compiled.reason,
          ...(target.compiled.mode === undefined ? {} : { mechanism: target.compiled.mode }),
        };
      if (target.directory._tag !== "supported")
        return {
          ...common,
          outcome: "unsupported",
          mechanism: target.compiled.mode,
          reasonCode: `subagent-placement-${target.directory._tag}`,
          reason: target.directory.reason,
        };
      return {
        ...common,
        outcome: state,
        mechanism: target.compiled.mode,
        reasonCode: "subagent-native-implementation",
        reason:
          location.scope === "user"
            ? userScopeRefusal({
                agentId: target.agent.id,
                agentName: agentById(target.agent.id).name,
                type: "subagents",
              })
            : `${target.compiled.mode} implementation for ${target.compiled.nativeName}`,
        path: target.directory.dir,
      };
    };
    /**
     * Every planned Subagent file, keyed by its physical path. Configured
     * agents that read one physical file share its generation, so whichever
     * writes it records the same currency.
     */
    const plannedFiles = (ref: SubagentExtensionRef, targets: PreparedTargets) =>
      Effect.gen(function* () {
        const files = new Map<
          string,
          {
            readonly unit: ManagedOutputPath;
            readonly content: string;
            readonly agentIds: string[];
            readonly bindings: Array<{ readonly path: string; readonly directory: string }>;
            readonly claimants: Array<{
              readonly provenance: ReturnType<typeof provenance>;
              readonly input: Extract<
                PreparedTargets[number]["compiled"],
                { readonly _tag: "Compiled" }
              >["input"];
            }>;
          }
        >();
        for (const target of targets) {
          if (target.directory._tag !== "supported" || target.compiled._tag !== "Compiled")
            continue;
          for (const output of target.compiled.outputs) {
            const { address } = yield* assertNativeMutationWithinRoots(
              nativeRoots,
              path.join(target.directory.dir, output.path),
              "content",
              baseDir,
            );
            const destination = address.referentPath ?? address.entryPath;
            const prior = files.get(destination);
            if (prior !== undefined && prior.content !== output.content)
              return yield* new SubagentNativeConflict({
                detail: `Configured consumers require incompatible Subagent bytes at ${destination}`,
              });
            const claimant = { provenance: provenance(ref), input: target.compiled.input };
            const binding = {
              path: path.join(target.directory.dir, output.path),
              directory: target.directory.dir,
            };
            if (prior !== undefined) {
              prior.claimants.push(claimant);
              prior.agentIds.push(target.agent.id);
              prior.bindings.push(binding);
              continue;
            }
            const unit = yield* scopeUnitPath(baseDir, destination).pipe(
              Effect.mapError(
                (cause) =>
                  new SubagentDefinitionInvalid({
                    detail: `Subagent output cannot be located beneath the workspace scope root: ${destination}`,
                    cause,
                  }),
              ),
            );
            if (Option.isNone(unit))
              return yield* new SubagentDefinitionInvalid({
                detail: `Subagent output is outside the workspace scope root: ${destination}`,
              });
            files.set(destination, {
              unit: unit.value,
              content: output.content,
              claimants: [claimant],
              agentIds: [target.agent.id],
              bindings: [binding],
            });
          }
        }
        return new Map(
          yield* Effect.forEach([...files], ([destination, file]) =>
            Effect.gen(function* () {
              return [
                destination,
                {
                  unit: file.unit,
                  content: file.content,
                  agentIds: [...new Set(file.agentIds)],
                  bindings: file.bindings,
                  claimants: file.claimants,
                  gen: yield* subagentProjectionGeneration(file.claimants),
                },
              ] as const;
            }),
          ),
        );
      });
    type PlannedFiles = Effect.Success<ReturnType<typeof plannedFiles>>;
    const decideAt = (args: {
      readonly planned: PlannedFiles;
      readonly rows?: ReadonlyMap<ManagedOutputPath, RecordedManagedOutputRow>;
      readonly destination: string;
      readonly bytes: Option.Option<string>;
      readonly posture: ManagedOutputOverrideFlags;
    }): SubagentWriteDecision => {
      const file = args.planned.get(args.destination);
      if (file === undefined)
        return {
          _tag: "conflict",
          reason: `Subagent file is not a planned destination: ${args.destination}`,
        };
      const action = wholeFileAction({
        recorded: Option.fromUndefinedOr(args.rows?.get(file.unit)),
        gen: file.gen,
        bytes: args.bytes,
        rendered: file.content,
        replaceUnrecorded: args.posture.replaceUnrecorded === true,
      });
      // Name the override only when the invocation's command offers it.
      return action === "conflict"
        ? {
            _tag: "conflict",
            reason:
              args.posture.replaceUnrecorded === false
                ? `AXM has no record of writing this subagent file: ${args.destination}; rerun with ${REPLACE_UNRECORDED_FLAG} to overwrite it`
                : `AXM has no record of writing this subagent file: ${args.destination}; move it aside to let AXM write it`,
          }
        : { _tag: action };
    };
    const readPackageForRef = (
      ref: SubagentExtensionRef,
      state: "projected" | "current",
      options?: { readonly sourceRoot?: string },
    ) =>
      Effect.gen(function* () {
        const readFs = (yield* workspaceReadPhaseFor(location))?.fileSystem ?? fs;
        if (options?.sourceRoot !== undefined) return yield* readPackage(options.sourceRoot);
        const canonical = getCanonicalPaths(ref).canonicalPath;
        if (
          state === "current" &&
          (yield* readFs.exists(path.join(canonical, manifestFilenameForType("subagent"))))
        )
          return yield* readPackage(canonical);
        if (ref.refType === "registry" || ref.refType === "package" || ref.refType === "http")
          return yield* Effect.gen(function* () {
            const directory =
              ref.refType === "package" || ref.refType === "http"
                ? (yield* sources.acquireForTransition(ref)).directory
                : (yield* sources.fetch(ref)).directory;
            return yield* readPackage(directory);
          });
        return yield* readPackage(fromFileLocation(ref.location));
      }).pipe(
        Effect.mapError((cause) =>
          cause._tag === "PlatformError"
            ? new SubagentDefinitionInvalid({ detail: "Cannot inspect Subagent source", cause })
            : cause,
        ),
      );
    const agentOutputStatusesForRef: SubagentManagerService["agentOutputStatusesForRef"] = (
      ref,
      state,
      options,
    ) =>
      Effect.scoped(
        Effect.gen(function* () {
          const phase = yield* workspaceReadPhaseFor(location);
          const configuredAgents =
            options?.configuredAgents ??
            (yield* (phase?.readers.settings ?? settings).configuredAgents);
          const pkg = yield* readPackageForRef(ref, state, options);
          const validated =
            options?.validateDestinations === true
              ? (yield* preflight(ref, pkg, configuredAgents)).targets
              : undefined;
          // The preflight's preparation is this call's own, but never outlives
          // the read phase it observed through: once that phase ends, the call
          // prepares again on live state.
          const targets =
            validated !== undefined && phase?.isActive() !== false
              ? validated
              : yield* preparedTargets(ref, pkg, configuredAgents);
          return targets.map((target) => outcomeForTarget(ref, target, state));
        }),
      );
    /** Native files of these names in every Subagent container, declared or not. */
    const observeNamed = (names: ReadonlySet<string>) =>
      observeNamedSubagentOutputs({ workspaceRoot: baseDir, scope: location.scope, names }).pipe(
        Effect.provideService(CodingAgentRepository, agentRepo),
      );
    /** The names a package's files carry: its own and each native name it renders. */
    const nativeNames = (ref: SubagentExtensionRef, targets: PreparedTargets) =>
      new Set([
        ref.subagent.name,
        ...targets.flatMap((target) =>
          target.compiled._tag === "Compiled" ? [target.compiled.nativeName] : [],
        ),
      ]);
    /**
     * An accepted Subagent's own name and every selected native name, from an
     * observation of it, or `None` when its accepted package cannot be read.
     * The package its payload check loaded at the observed root is that root's
     * load; any other root is loaded here.
     */
    const acceptedNamesFrom = (
      name: string,
      canonical: Option.Option<AcceptedCanonicalObservation>,
      observedPackage: Option.Option<{
        readonly root: string;
        readonly loaded: () => Option.Option<DecodedSubagentPackage>;
      }>,
    ) =>
      Effect.gen(function* () {
        const root = Option.flatMap(canonical, (state) =>
          Option.fromUndefinedOr(state.observation.path),
        );
        if (Option.isNone(root)) return Option.none<ReadonlySet<string>>();
        const captured = Option.filter(observedPackage, (loaded) => loaded.root === root.value);
        const pkg = Option.isSome(captured)
          ? captured.value.loaded()
          : Option.map(yield* readPackage(root.value).pipe(Effect.option), (read) => read.package);
        if (Option.isNone(pkg)) return Option.none<ReadonlySet<string>>();
        const agents = yield* agentRepo.all;
        return Option.some<ReadonlySet<string>>(
          new Set([
            name,
            ...agents.flatMap((agent) => {
              // A missing resource does not release a declared native name to
              // another package's orphan cleanup.
              const selected = selectSubagentImplementation(pkg.value, agent.id);
              return selected.kind === "unsupported"
                ? []
                : [selected.kind === "native" ? selected.native.name : selected.name];
            }),
          ]),
        );
      });
    /**
     * `acceptedNamesFrom` over a fresh observation of the accepted Subagent,
     * naming it from the package that observation's payload check loaded.
     */
    const acceptedNames = (name: string) =>
      Effect.gen(function* () {
        const captured = yield* acceptedCanonicalObservationCapturing({
          type: "subagent",
          name,
        }).pipe(Effect.option);
        return yield* acceptedNamesFrom(
          name,
          Option.flatMap(captured, (capture) => capture.observed),
          Option.flatMap(captured, (capture) => capture.subagentPackage ?? Option.none()),
        );
      });
    /**
     * Stems of recorded Subagent files that no declared Subagent names, by its
     * own or a native name: what a renamed native output leaves behind. When
     * any declared package cannot be read, nothing is treated as orphaned.
     */
    const orphanStems = (
      declaredNames: ReadonlySet<string>,
      rows: ReadonlyMap<ManagedOutputPath, RecordedManagedOutputRow>,
    ) =>
      Effect.gen(function* () {
        // A declared name always claims its own stem; packages are read only
        // when some recorded stem is not a declared name.
        const stems = new Set(
          [...rows.keys()]
            .map((unit) => extensionNameFromFilename(path.basename(unit)))
            .filter((stem) => !declaredNames.has(stem)),
        );
        if (stems.size === 0) return stems;
        const claimed = new Set<string>();
        for (const name of declaredNames) {
          const names = yield* acceptedNames(name);
          if (Option.isNone(names)) return new Set<string>();
          for (const claim of names.value) claimed.add(claim);
        }
        return new Set([...stems].filter((stem) => !claimed.has(stem)));
      });
    /**
     * Withdraw this Subagent's recorded files outside `keep`, and recorded
     * files no declared Subagent names. Each passes the deletion guard, and its
     * row is withdrawn whether it is deleted or kept; a modified file is deleted
     * only under the invocation's `--discard-modified`.
     * With `reportUnrecorded`, a same-named file AXM never recorded in a
     * configured agent's container is reported as retained.
     */
    const retireOutputs = (args: {
      readonly names: ReadonlySet<string>;
      readonly declaredNames: ReadonlySet<string>;
      readonly keep: ReadonlySet<string>;
      readonly rows: ReadonlyMap<ManagedOutputPath, RecordedManagedOutputRow>;
      readonly reportUnrecorded: boolean;
    }) =>
      Effect.gen(function* () {
        if (args.rows.size === 0 && !args.reportUnrecorded)
          return { outputs: [], nativeLocations: [], rowChanges: [] };
        const posture = yield* ManagedOutputOverrides;
        const configuredAgentIds = new Set(yield* settings.configuredAgents);
        const orphans = yield* orphanStems(args.declaredNames, args.rows);
        const outputs = (yield* observeNamed(new Set([...args.names, ...orphans]))).filter(
          (output) => !args.keep.has(output.path),
        );
        const recordedOutputs: Array<{
          readonly output: AgentOutputObservation;
          readonly unit: ManagedOutputPath;
          readonly recorded: RecordedManagedOutputRow;
        }> = [];
        const unrecorded: Array<AgentOutputObservation> = [];
        for (const output of outputs) {
          const unit = yield* scopeUnitPath(baseDir, output.path);
          const recorded = Option.flatMap(unit, (key) =>
            Option.fromUndefinedOr(args.rows.get(key)),
          );
          if (Option.isSome(unit) && Option.isSome(recorded))
            recordedOutputs.push({ output, unit: unit.value, recorded: recorded.value });
          else if (
            args.reportUnrecorded &&
            args.names.has(output.entryName) &&
            output.claimantAgentIds.some((agentId) => configuredAgentIds.has(agentId))
          )
            unrecorded.push(output);
        }
        const before = yield* nativeArtifactLocationOutcomes({
          workspaceRoot: baseDir,
          scope: location.scope,
          agents: yield* agentRepo.all,
          configuredAgentIds,
          sharedSkillPolicy: false,
          targets: [...recordedOutputs.map(({ output }) => output), ...unrecorded].map(
            (output) => ({
              path: output.path,
              kind: "subagent" as const,
              state: "unchanged" as const,
            }),
          ),
        });
        const withdrawn: Array<AgentOutputObservation> = [];
        const retained = new Map<string, string>(
          unrecorded.map((output) => [
            output.path,
            retainedOutputDetail(output.path, "unrecorded", posture),
          ]),
        );
        const rowChanges: Array<ManagedOutputRowChange> = [];
        for (const { output, unit, recorded } of recordedOutputs) {
          const result = yield* removeSubagentFiles({
            nativeRoots,
            workspaceRoot: baseDir,
            scope: location.scope,
            subagentName: output.entryName,
            renderedFilePaths: [path.relative(baseDir, output.path)],
            decideRemoval: ({ filePath, fileSystem, bytes }) =>
              Effect.gen(function* () {
                const decision = yield* decideOutputDeletion({
                  bytes: Option.some(bytes),
                  source: { fileSystem, path: filePath },
                  recorded: Option.some(recorded),
                  expectedRender: Option.none(),
                  discardModified: posture.discardModified === true,
                });
                return decision._tag === "delete"
                  ? decision
                  : {
                      _tag: "retain" as const,
                      reason: retainedOutputDetail(filePath, decision.reason, posture),
                    };
              }),
          });
          rowChanges.push({ kind: "subagents", path: unit, row: undefined });
          if (result._tag !== "success") continue;
          if (result.renderedFilePaths.length > 0) withdrawn.push(output);
          for (const kept of result.retained ?? []) retained.set(output.path, kept.reason);
        }
        const nativeLocations = (yield* retiredNativeArtifactLocationOutcomes(before)).map(
          (unit): NativeLocationOutcome => {
            const reason =
              retained.get(unit.address.path) ??
              unit.aliases.map((alias) => retained.get(alias)).find((found) => found !== undefined);
            if (reason === undefined || unit.state !== "retained") return unit;
            return { ...unit, ownership: "unowned", state: "retained", reason };
          },
        );
        return { outputs: withdrawn, nativeLocations, rowChanges };
      }).pipe(
        Effect.mapError(
          (cause) =>
            new SubagentIoFailed({ detail: "Cannot retire obsolete Subagent outputs", cause }),
        ),
      );
    const stageRows = (changes: ReadonlyArray<ManagedOutputRowChange>) =>
      changes.length === 0 ? Effect.void : accepted.withBatch(accepted.stageProjections(changes));
    /** Only a missing destination can be planned as a new file. */
    const readPlannedFile = (reader: FileSystem.FileSystem, destination: string) =>
      readFileStringIfPresent(reader, destination).pipe(
        Effect.mapError(
          (cause) =>
            new SubagentDefinitionInvalid({
              detail: `Cannot read planned Subagent file ${destination}`,
              cause,
            }),
        ),
      );
    const readDestination = (destination: string) =>
      Effect.flatMap(workspaceReadPhaseFor(location), (phase) =>
        readPlannedFile(phase?.fileSystem ?? fs, destination),
      );
    /**
     * Refuse before any write when a planned destination holds a file AXM has
     * no record of writing and whose bytes differ from the render. An
     * observation passes `report`: it checks the plan's shape and leaves the
     * unrecorded file to read as not current.
     */
    const preflight = (
      ref: SubagentExtensionRef,
      pkg: PreparedPackage,
      configuredAgents?: ReadonlyArray<string>,
      unrecorded: "refuse" | "report" = "refuse",
      read: typeof readDestination = readDestination,
    ) =>
      Effect.gen(function* () {
        const targets = yield* preparedTargets(ref, pkg, configuredAgents);
        for (const target of targets)
          if (target.directory._tag === "misconfigured")
            return yield* new SubagentDefinitionInvalid({ detail: target.directory.reason });
        const planned = yield* plannedFiles(ref, targets);
        if (unrecorded === "report") return { targets, planned };
        const posture = yield* ManagedOutputOverrides;
        let rows: Effect.Success<typeof subagentRows> | undefined;
        for (const [destination, file] of planned) {
          // A preflight only refuses an unrecorded conflict. Read ownership
          // when the destination would otherwise be refused. The writer
          // still reads current rows and checks the actual native file.
          const decision = decideAt({
            planned,
            destination,
            bytes: yield* read(destination),
            posture,
          });
          if (decision._tag !== "conflict") continue;
          rows ??= yield* subagentRows;
          if (rows.has(file.unit)) continue;
          return yield* new SubagentNativeConflict({
            detail: decision.reason,
            problem: {
              code: "projection-output-unrecorded",
              paths: [destination],
            },
          });
        }
        return { targets, planned };
      }).pipe(
        Effect.mapError((cause) =>
          cause instanceof SubagentDefinitionInvalid || cause instanceof SubagentNativeConflict
            ? cause
            : new SubagentDefinitionInvalid({
                detail: "Subagent native destination preflight failed",
                cause,
              }),
        ),
      );
    const materializeCanonical = (
      ref: SubagentExtensionRef,
      force: boolean,
      nativeInsertionEligible: boolean,
      project: boolean,
      needContentHash = true,
    ) =>
      Effect.gen(function* () {
        let packageHash: Effect.Success<ReturnType<typeof observePackageContentHash>> | undefined;
        const { canonicalPath } = getCanonicalPaths(ref);
        let prepared: Effect.Success<ReturnType<typeof preflight>> | undefined;
        let validations = 0;
        const validateWith = (
          root: string,
          read: typeof readDestination,
          observed?: WalkedFileText,
        ) =>
          Effect.gen(function* () {
            const pkg = yield* readPackage(root, undefined, observed);
            if (project) prepared = yield* preflight(ref, pkg, undefined, "refuse", read);
            packageHash =
              needContentHash && observed?.contentHash !== undefined
                ? yield* observed.contentHash
                : undefined;
            validations++;
          });
        // What the source validation read at each planned destination, before
        // acquisition. Only a validation of the canonical path itself judges
        // from it: acquisition reaches that validation having written nothing,
        // either keeping the accepted tree or acquiring the source in place. A
        // staged copy is validated at its staging path, after staging writes,
        // and reads afresh, as does a destination the source did not plan.
        // Acquisition's reuse decision recovers the canonical path before it
        // validates it; it is taken only for a Registry ref, which has no
        // source validation, or for an external `reuse`, under which the
        // canonical validation reads afresh too.
        const external: Parameters<typeof acquireCanonicalForRef>[0]["external"] = {
          sourcePath: (packageRoot) => packageRoot,
          targetPath: canonicalPath,
        };
        const sourceReads = new Map<string, Option.Option<string>>();
        const validate = (root: string, observed?: WalkedFileText) =>
          validateWith(
            root,
            (destination) => {
              const kept = sourceReads.get(destination);
              return root === canonicalPath && external.reuse !== true && kept !== undefined
                ? Effect.succeed(kept)
                : readDestination(destination);
            },
            observed,
          );
        if (ref.refType === "workspace") {
          yield* verifyWorkspaceRefLocation({
            ref,
            scope: location.scope,
            canonicalPath,
            invalid: (detail) => new SubagentDefinitionInvalid({ detail }),
          });
          const treeIntegrity = yield* inspectMaterializedPackage(canonicalPath, {
            validate,
            validationFiles: "package-content",
          });
          return { treeIntegrity, prepared, packageHash };
        }
        if (ref.refType !== "registry")
          yield* validateWith(
            yield* acquiredDirectoryForRef(ref, fromFileLocation(ref.location)),
            (destination) =>
              Effect.tap(readDestination(destination), (bytes) =>
                Effect.sync(() => sourceReads.set(destination, bytes)),
              ),
          );
        const beforeAcquisition = validations;
        const materialized = yield* acquireCanonicalForRef({
          ref,
          nativeInsertionEligible,
          baseDir,
          canonicalPath,
          accepted: yield* lockfile.entry("subagent", ref.subagent.name),
          force,
          validate,
          validationFiles: "package-content",
          copyFailure: {
            code: "internal",
            detail: (target) => `Failed to copy subagent files to ${target}`,
          },
          external,
        });
        // Acquisition validates staged bytes before promotion and validates
        // reused canonical bytes. The self-copy path performs neither; retain
        // its fresh check. Prepared outputs belong to that accepted snapshot.
        if (validations === beforeAcquisition) yield* validate(canonicalPath);
        return { treeIntegrity: materialized.treeIntegrity, prepared, packageHash };
      });
    const materializeInstall: SubagentManagerService["materializeInstall"] = Effect.fn(
      "SubagentManager.materializeInstall",
    )(function* ({
      ref,
      force,
      nativeInsertionEligible,
      nativeInsertionEligiblePaths,
      preparedSourceHash,
    }) {
      const { canonicalPath } = getCanonicalPaths(ref);
      const posture = yield* ManagedOutputOverrides;
      const declaredNames = yield* captureSubagentOutputNames();
      const materialized = yield* materializeCanonical(
        ref,
        force === true,
        nativeInsertionEligible === true,
        true,
        !(
          ref.refType === "workspace" &&
          preparedSourceHash !== undefined &&
          path.resolve(preparedSourceHash.root) === path.resolve(canonicalPath)
        ),
      );
      const prepared = materialized.prepared;
      if (prepared === undefined)
        return yield* new SubagentDefinitionInvalid({
          detail: "Subagent publication has no prepared native outputs",
        });
      const { targets, planned } = prepared;
      const rows = yield* subagentRows;
      const results = yield* applyProjectionPlansWithResults(
        [...planned].map(([destination, file]) =>
          planSingletonProjection({
            unitId: "subagent:native-profile",
            targetFile: destination,
            contributor: ref,
            adapter: {
              observe: () =>
                Effect.succeed({
                  unitId: "subagent:native-profile",
                  path: destination,
                  present: false,
                  current: false,
                  expectedContributors: [ref.subagent.name],
                  observedContributors: [],
                }),
              apply: () =>
                Effect.gen(function* () {
                  const outcome = yield* writePreparedSubagentFile({
                    workspaceRoot: baseDir,
                    filePath: destination,
                    content: file.content,
                    bindings: file.bindings,
                    decideWrite: ({ filePath, prior }) =>
                      Effect.succeed(
                        decideAt({
                          planned,
                          rows,
                          destination: filePath,
                          bytes: prior,
                          posture,
                        }),
                      ),
                    nativeRoots,
                    nativeInsertionEligible: nativeInsertionEligible === true,
                    ...(nativeInsertionEligiblePaths === undefined
                      ? {}
                      : { nativeInsertionEligiblePaths }),
                  });
                  if (outcome._tag === "conflict")
                    return yield* new SubagentDefinitionInvalid({ detail: outcome.reason });
                  const output =
                    outcome.decision === "current"
                      ? undefined
                      : yield* managedOutputDigest(file.content, {
                          fileSystem: yield* FileSystem.FileSystem,
                          path: destination,
                        });
                  return { destination, file, outcome, output };
                }),
            },
          }),
        ),
      );
      const keep = new Set(results.map(({ destination }) => destination));
      const written = results.flatMap(({ file, output }): ReadonlyArray<ManagedOutputRowChange> =>
        output === undefined
          ? []
          : [{ kind: "subagents", path: file.unit, row: { gen: file.gen, output } }],
      );
      const retired = yield* retireOutputs({
        names: nativeNames(ref, targets),
        declaredNames,
        keep,
        rows,
        reportUnrecorded: false,
      });
      yield* stageRows([...retired.rowChanges, ...written]);
      const nativeLocations = yield* nativeArtifactLocationOutcomes({
        workspaceRoot: baseDir,
        scope: location.scope,
        agents: yield* agentRepo.all,
        configuredAgentIds: new Set(targets.map(({ agent }) => agent.id)),
        sharedSkillPolicy: false,
        targets: results.map(({ destination, outcome }) => ({
          path: destination,
          kind: "subagent",
          state: outcome.change,
        })),
      }).pipe(
        Effect.mapError(
          (cause) =>
            new SubagentIoFailed({ detail: "Cannot observe native Subagent locations", cause }),
        ),
      );
      // A caller's hash of this exact workspace package root stands for the
      // hash here when no file this install wrote or withdrew lies in that tree.
      const touchedPackage = () =>
        [
          ...results.flatMap(({ destination, file }) => [
            destination,
            ...file.bindings.map((binding) => binding.path),
          ]),
          ...retired.outputs.map((output) => output.path),
        ].some((file) => isLexicallyWithin(path, canonicalPath, file));
      const sourceHash =
        ref.refType === "workspace" &&
        preparedSourceHash !== undefined &&
        path.resolve(preparedSourceHash.root) === path.resolve(canonicalPath) &&
        !touchedPackage()
          ? preparedSourceHash.hash
          : materialized.packageHash !== undefined && !touchedPackage()
            ? materialized.packageHash
            : yield* observePackageContentHash(canonicalPath);
      return {
        sourceHash: Option.some(sourceHash),
        treeIntegrity: Option.fromUndefinedOr(materialized.treeIntegrity),
        observation: {
          nativeLocations: combineNativeLocationOutcomes([
            ...nativeLocations,
            ...retired.nativeLocations,
          ]),
          agents: [...new Set(results.flatMap(({ file }) => file.agentIds))],
          agentOutputStatuses: targets.map((target) => outcomeForTarget(ref, target, "projected")),
          targets: results
            .map(({ file }) => ({ path: file.unit, agentIds: file.agentIds }))
            .sort((a, b) => a.path.localeCompare(b.path)),
        },
      } satisfies HashedMaterializationFacts;
    });
    const makeMaterializeRemoval = (
      retainCanonical: boolean,
    ): SubagentManagerService["materializeUninstall"] =>
      Effect.fn("SubagentManager.materializeRemoval")(function* ({ target }) {
        const { canonical, names, declaredNames, rows } = yield* operations.prepare(
          "observations",
          Effect.gen(function* () {
            const { observed, subagentPackage } = yield* acceptedCanonicalObservationCapturing({
              type: "subagent",
              name: target.name,
            });
            const declaredNames = yield* captureSubagentOutputNames();
            const names = yield* acceptedNamesFrom(
              target.name,
              observed,
              subagentPackage ?? Option.none(),
            );
            return { canonical: observed, names, declaredNames, rows: yield* subagentRows };
          }),
        );
        const retired = yield* retireOutputs({
          names: Option.getOrElse(names, () => new Set([target.name])),
          declaredNames,
          keep: new Set(),
          rows,
          reportUnrecorded: true,
        });
        yield* stageRows(retired.rowChanges);
        if (!retainCanonical) {
          const root = removableAcceptedCanonicalPath(canonical);
          if (Option.isSome(root)) yield* retireCanonicalDirectory(root.value);
        }
        return {
          sourceHash: Option.none(),
          treeIntegrity: Option.none(),
          observation: {
            nativeLocations: retired.nativeLocations,
            agents: [
              ...new Set(retired.outputs.flatMap((output) => output.claimantAgentIds)),
            ].sort(),
            targets: retired.outputs.map((output) => ({
              path: path.relative(baseDir, output.path),
              agentIds: output.claimantAgentIds,
            })),
          },
        };
      });
    const projectionObservation: SubagentManagerService["projectionObservation"] = (ref, options) =>
      Effect.gen(function* () {
        const phase = yield* workspaceReadPhaseFor(location);
        const readFs = phase?.fileSystem ?? fs;
        const configuredAgents =
          options?.configuredAgents ??
          (yield* (phase?.readers.settings ?? settings).configuredAgents);
        const pkg = yield* readPackage(
          options?.sourceRoot ?? getCanonicalPaths(ref).canonicalPath,
          options?.parsedManifest,
        );
        // A caller about to write refuses an unrecorded file first, from the
        // package this call just loaded, as `agentOutputStatusesForRef`'s
        // destination validation does; that preflight's preparation and plan
        // are the ones a reporting preflight would compute from the same
        // inputs. Otherwise observation reports an unrecorded file as not
        // current; only a write refuses it.
        // The bytes the refusing preflight read at each planned destination,
        // kept for this call's write judgment; a reporting preflight reads none.
        const preflightBytes = new Map<string, Option.Option<string>>();
        const prepared =
          options?.validateDestinations === true
            ? yield* preflight(ref, pkg, configuredAgents, "refuse", (destination) =>
                readDestination(destination).pipe(
                  Effect.tap((bytes) => Effect.sync(() => preflightBytes.set(destination, bytes))),
                ),
              )
            : yield* preflight(ref, pkg, configuredAgents, "report");
        // The preflight's preparation and plan serve the rest of this call, but
        // never outlive the read phase they observed through: once that phase
        // ends, the call prepares and plans again on live state.
        const targets =
          phase?.isActive() !== false
            ? prepared.targets
            : yield* preparedTargets(ref, pkg, configuredAgents);
        const rows = yield* subagentRows;
        const plannedByPreflight = phase?.isActive() !== false;
        const planned = plannedByPreflight ? prepared.planned : yield* plannedFiles(ref, targets);
        // Each planned output's destination, as the plan asserted its containment.
        const plannedDestinations = new Map<string, string>();
        for (const [destination, file] of planned)
          for (const binding of file.bindings)
            plannedDestinations.set(path.resolve(binding.path), destination);
        const allAgents = yield* agentRepo.all;
        // The readers and every planned output, located once while the read
        // phase holds; an output reached after it ends is located live.
        let locations:
          Effect.Success<ReturnType<typeof captureNativeArtifactLocations>> | undefined;
        const observations = [];
        // Whether each planned file exists, by its physical path, as this call
        // probed it.
        const presence = new Map<string, boolean>();
        for (const target of targets) {
          if (target.directory._tag === "misconfigured") {
            observations.push({ present: false, current: false, nativeLocations: [] });
            continue;
          }
          if (target.directory._tag !== "supported" || target.compiled._tag !== "Compiled")
            continue;
          for (const output of target.compiled.outputs) {
            const file = path.resolve(target.directory.dir, output.path);
            // The plan's containment answers while the phase it was asserted in
            // holds, or when it was planned again after that phase ended; an
            // output it does not answer is asserted again.
            const destination =
              (!plannedByPreflight || phase?.isActive() !== false
                ? plannedDestinations.get(file)
                : undefined) ??
              (yield* assertNativeMutationWithinRoots(nativeRoots, file, "content", baseDir).pipe(
                Effect.map(({ address }) => address.referentPath ?? address.entryPath),
              ));
            const planFile = planned.get(destination);
            const present = yield* readFs.exists(file).pipe(
              Effect.mapError(
                (cause) =>
                  new SubagentDefinitionInvalid({
                    detail: `Cannot inspect planned Subagent file ${file}`,
                    cause,
                  }),
              ),
            );
            presence.set(destination, present);
            // A declared Subagent owns its planned path; currency is the
            // recorded generation, never the file's bytes.
            const current =
              planFile !== undefined &&
              projectionIsCurrent(
                Option.fromUndefinedOr(rows.get(planFile.unit)),
                planFile.gen,
                present,
              );
            if (locations === undefined && phase?.isActive() !== false)
              locations = yield* captureNativeArtifactLocations({
                workspaceRoot: baseDir,
                scope: location.scope,
                agents: allAgents,
                kinds: ["subagent"],
                sharedSkillPolicy: false,
                entries: targets.flatMap(({ directory, compiled }) => {
                  if (directory._tag !== "supported" || compiled._tag !== "Compiled") return [];
                  const { dir } = directory;
                  return compiled.outputs.map((compiledOutput) =>
                    path.resolve(dir, compiledOutput.path),
                  );
                }),
              });
            const captured = phase?.isActive() !== false ? locations : undefined;
            const nativeLocations = yield* nativeArtifactLocationOutcomes({
              workspaceRoot: baseDir,
              scope: location.scope,
              agents: allAgents,
              configuredAgentIds: new Set(targets.map(({ agent }) => agent.id)),
              sharedSkillPolicy: false,
              ...(captured === undefined
                ? {}
                : { readers: captured.readers, locationSet: captured.locationSet }),
              targets: [
                {
                  path: file,
                  kind: "subagent",
                  state: current ? "unchanged" : present ? "updated" : "created",
                },
              ],
            });
            observations.push({
              present,
              current,
              nativeLocations: nativeLocations.map((unit) => {
                const { proof: _proof, ...facts } = unit;
                return present
                  ? { ...facts, ownership: "owned" as const, proof: "declared-native-path" }
                  : { ...facts, ownership: "absent" as const };
              }),
            });
          }
        }
        // A recorded file of this Subagent outside the plan is withdrawn on the
        // next write, so the projection is not current until it is gone.
        let obsolete = false;
        if (rows.size > 0) {
          const declaredNames = yield* captureSubagentOutputNames();
          for (const output of yield* observeNamed(
            new Set([...nativeNames(ref, targets), ...(yield* orphanStems(declaredNames, rows))]),
          )) {
            if (planned.has(output.path)) continue;
            const unit = yield* scopeUnitPath(baseDir, output.path);
            if (Option.isSome(unit) && rows.get(unit.value) !== undefined) {
              obsolete = true;
              break;
            }
          }
        }
        // What a reconciliation would write, judged by the same decision the
        // install applies, so the preview flags a replaced hand edit. A current
        // row decides without reading the file's bytes.
        const { replaceUnrecorded } = yield* ManagedOutputOverrides;
        const writes: Array<JobStepArtifactTarget> = [];
        for (const [destination, file] of planned) {
          const recorded = Option.fromUndefinedOr(rows.get(file.unit));
          // The probe above answers while its read phase holds; a file it did
          // not reach, or a phase that has ended, is probed again.
          const probed = phase?.isActive() !== false ? presence.get(destination) : undefined;
          if (
            Option.isSome(recorded) &&
            projectionIsCurrent(
              recorded,
              file.gen,
              probed ??
                (yield* readFs.exists(destination).pipe(
                  Effect.mapError(
                    (cause) =>
                      new SubagentDefinitionInvalid({
                        detail: `Cannot inspect planned Subagent file ${destination}`,
                        cause,
                      }),
                  ),
                )),
            )
          )
            continue;
          // The refusing preflight's bytes judge the write while its read phase
          // holds and it read through the port this judgment reads through;
          // otherwise the file is read again.
          const kept =
            phase?.isActive() !== false && readFs === fs
              ? preflightBytes.get(destination)
              : undefined;
          const decision = yield* decideWholeFileWrite({
            recorded,
            gen: file.gen,
            bytes: kept ?? (yield* readPlannedFile(readFs, destination)),
            rendered: file.content,
            replaceUnrecorded: replaceUnrecorded === true,
          });
          if (decision._tag !== "write") continue;
          writes.push({
            path: path.relative(baseDir, destination),
            change: decision.lastWrite === "absent" ? "created" : "updated",
            ...(decision.lastWrite === "absent" ? {} : { lastWrite: decision.lastWrite }),
          });
        }
        // A departure changes the inputs of a shared file even though all
        // claimants already agreed on its bytes. Rebind only a current row,
        // preserving the digest of the last write, including after local edits.
        const retainedRows: ManagedOutputRowChange[] = [];
        const remaining = options?.remainingAgents;
        if (remaining !== undefined && configuredAgents.some((id) => !remaining.includes(id))) {
          for (const [destination, file] of planned) {
            const kept = file.claimants.filter(({ input }) => remaining.includes(input.agentId));
            if (kept.length === 0 || kept.length === file.claimants.length) continue;
            const recorded = rows.get(file.unit);
            if (
              recorded === undefined ||
              !projectionIsCurrent(
                Option.some(recorded),
                file.gen,
                presence.get(destination) === true,
              )
            )
              continue;
            retainedRows.push({
              kind: "subagents",
              path: file.unit,
              row: { gen: yield* subagentProjectionGeneration(kept), output: recorded.row.output },
            });
          }
        }
        return {
          ...(retainedRows.length === 0 ? {} : { retainedRows }),
          present: observations.every((item) => item.present),
          current: !obsolete && observations.every((item) => item.current),
          nativeLocations: combineNativeLocationOutcomes(
            observations.flatMap((item) => item.nativeLocations),
          ),
          agentOutputStatuses: targets.map((target) => outcomeForTarget(ref, target, "current")),
          ...(writes.length === 0
            ? {}
            : { targets: writes.sort((left, right) => left.path.localeCompare(right.path)) }),
        };
      }).pipe(
        Effect.mapError((cause) =>
          cause._tag === "NativeLocationError"
            ? new SubagentDefinitionInvalid({
                detail: "Cannot observe planned Subagent locations",
                cause,
              })
            : cause,
        ),
      );
    return {
      projectionObservation,
      agentOutputStatusesForRef,
      ...makeBaseManagerMembers({
        location,
        type: "subagent",
        spanPrefix: "SubagentManager",
        records,
        settings,
        materializeInstall,
      }),
      materializeInstall,
      acquireCanonical: ({ ref, force, nativeInsertionEligible }) =>
        Effect.gen(function* () {
          const { canonicalPath } = getCanonicalPaths(ref);
          const materialized = yield* materializeCanonical(
            ref,
            force === true,
            nativeInsertionEligible === true,
            false,
          );
          return {
            sourceHash: Option.some(
              materialized.packageHash ?? (yield* observePackageContentHash(canonicalPath)),
            ),
            treeIntegrity: Option.fromUndefinedOr(materialized.treeIntegrity),
            observation: { agents: [], targets: [] },
          };
        }),
      listMaterializable: () =>
        Effect.gen(function* () {
          const phase = yield* workspaceReadPhaseFor(location);
          const desired = phase?.readers.desired ?? (yield* DesiredStateReader);
          const { inputs } = yield* desired.evaluate();
          // Keep configured row order without scanning installed packages during each readback.
          const entries = Object.entries(inputs.settings.subagents ?? {}).sort(([a], [b]) =>
            a.localeCompare(b),
          );
          return yield* listMaterializableFromDisk({
            type: "subagent",
            records: phase?.records ?? records,
            configured: Object.fromEntries(entries),
            env: {
              fs: phase?.fileSystem ?? fs,
              path,
              scope: location.scope,
              layout: currentLayout(),
            },
          });
        }),
      materializeUninstall: makeMaterializeRemoval(false),
      materializeDeactivate: makeMaterializeRemoval(true),
      acceptedResolution: Effect.fn("SubagentManager.acceptedResolution")(
        (args: Parameters<SubagentManagerService["acceptedResolution"]>[0]) =>
          acceptedResolutionFor({ ...args, path, baseDir }),
      ),
    } satisfies SubagentManagerService;
  }),
);
