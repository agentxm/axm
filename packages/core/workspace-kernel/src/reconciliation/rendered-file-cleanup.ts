import { readFileStringIfPresent } from "@agentxm/host-primitives";
import type { NativeEntryRemoval } from "../locations/index.js";
/**
 * Destructive reconciliation of AXM-owned agent-native outputs. Read-only
 * ownership and claimant discovery lives in `@agentxm/workspace-kernel/projection`.
 *
 * @experimental This API is unstable and may change without notice.
 */

import {
  combineNativeLocationOutcomes,
  assertNativeMutationWithinRoots,
  nativeAuthorityRoots,
  resolveNativeReferent,
  type NativeLocationOutcome,
} from "../locations/index.js";
import type * as Config from "effect/Config";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Result from "effect/Result";
import {
  CodingAgentRepository,
  decideOutputDeletion,
  nativeArtifactLocationOutcomes,
  ManagedOutputOverrides,
  retainedOutputDetail,
  retiredNativeArtifactLocationOutcomes,
  observeAgentOutputs,
  captureAgentOutputAuthority,
  scopeUnitPathBeneath,
  type AgentOutputAuthority,
  type AgentOutputInventory,
  type AgentOutputObservation,
} from "../projection/index.js";
import { NativeWriteAuthority, nativeConfigObservationReason } from "../agent-adapters/index.js";
import type { PerAgentType } from "@agentxm/extension-model/unstable/extensions/common";
import {
  DesiredStateReader,
  LockfileReader,
  SettingsReader,
  WorkspaceLocation,
  recordedManagedOutputRows,
  prepareWorkspaceRead,
  verifyWorkspaceRead,
  type WorkspaceOperations,
  type ManagedOutputRowChange,
} from "../workspace-state/index.js";
import {
  protectSelectedWorkspaceEntry,
  recordFootprint,
  retireCopiedDirectory,
  retireWorkspacePath,
} from "../settlement/index.js";
import { type WorkspaceSyncCleanupFailure, syncRefused } from "./errors.js";
import type { OperationRefused } from "../operations/index.js";

export interface ReconcileAgentOutputsResult {
  readonly removedPaths: ReadonlyArray<string>;
  readonly preservedPaths: ReadonlyArray<string>;
  readonly nativeLocations?: ReadonlyArray<NativeLocationOutcome>;
  /** `subagents` row withdrawals the caller stages with the removals. */
  readonly rowChanges: ReadonlyArray<ManagedOutputRowChange>;
  /** Recorded files the deletion guard kept because they were modified. */
  readonly warnings: ReadonlyArray<string>;
}

export interface ReconcileAgentOutputsArgs {
  readonly authority?: AgentOutputAuthority;
  readonly desiredAgentIds: ReadonlySet<string>;
  readonly expectedNames: Readonly<Record<PerAgentType, ReadonlySet<string>>>;
  readonly dryRun?: boolean;
  readonly subjects?: ReadonlyArray<{ readonly type: string; readonly name: string }>;
  /** Delete recorded Subagent files even when they were modified since AXM wrote them. */
  readonly discardModified?: boolean;
  /**
   * The inventory a dry run describes, when its caller observed it in the same
   * read phase with these desired agents, expected names and authority. A run
   * that removes outputs ignores it and inventories live, before and after.
   */
  readonly preparedInventory?: AgentOutputInventory;
}

/**
 * The deletion guard over one owned Subagent residue file. Only a file with a
 * recorded row is a candidate; its row is withdrawn whether it is deleted or
 * kept.
 */
type SubagentResidueDecision =
  | { readonly _tag: "unrecorded" }
  | { readonly _tag: "delete"; readonly rowChange: ManagedOutputRowChange }
  | {
      readonly _tag: "retain";
      readonly rowChange: ManagedOutputRowChange;
      readonly reason: string;
    };

const inventory = (
  args: ReconcileAgentOutputsArgs,
  options: { readonly retainSkillLocations?: boolean } = {},
): Effect.Effect<
  AgentOutputInventory,
  OperationRefused | Config.ConfigError,
  | CodingAgentRepository
  | FileSystem.FileSystem
  | Path.Path
  | SettingsReader
  | DesiredStateReader
  | WorkspaceLocation
  | NativeWriteAuthority
> =>
  Effect.gen(function* () {
    const settings = yield* SettingsReader;
    const location = yield* WorkspaceLocation;
    const layout = yield* Ref.get(location.layout);
    const authority =
      args.authority ??
      (yield* captureAgentOutputAuthority().pipe(
        Effect.mapError((cause) =>
          cleanupFailure("Cannot establish native output ownership", cause),
        ),
      ));
    return yield* observeAgentOutputs({
      workspaceRoot: location.baseDir,
      nativeDirectoryInputs: location.nativeDirectoryInputs,
      scope: location.scope,
      desiredAgentIds: args.desiredAgentIds,
      expectedNames: args.expectedNames,
      authoredSkills: {
        layout,
        entries: yield* settings
          .entries("skill")
          .pipe(
            Effect.mapError((cause) =>
              cleanupFailure("Failed to read authored skill declarations", cause),
            ),
          ),
      },
      ...authority,
      ...(options.retainSkillLocations === true ? { retainSkillLocations: true } : {}),
    });
  });

const cleanupFailure = (detail: string, cause: unknown) =>
  syncRefused({ category: "internal", detail, cause });

const removeOwnedFile = (
  fs: FileSystem.FileSystem,
  output: AgentOutputObservation,
  root: string,
  nativeRoots: ReadonlyArray<string>,
) =>
  Effect.gen(function* () {
    const { address } = yield* assertNativeMutationWithinRoots(
      nativeRoots,
      output.path,
      "entry",
      root,
    );
    const selected = { fs, path: yield* Path.Path, address };
    const recordRemoval = recordFootprint({ path: address.entryPath, change: "removed" });
    if (output.proof === "canonical-source-link" || address.kind === "symlink") {
      if (output.nativeEntry === undefined || Result.isFailure(output.nativeEntry))
        return yield* cleanupFailure("Cannot identify the selected native entry", output.path);
      yield* retireWorkspacePath(
        { address: output.nativeEntry.success },
        { emptyOnly: false, selected },
      );
    } else if (output.proof === "copied-directory-receipt") {
      yield* protectSelectedWorkspaceEntry(output.path, selected);
      yield* retireCopiedDirectory(address.entryPath);
      yield* recordRemoval;
    } else {
      // Directory-wide markers cannot authorize removal of foreign children.
      if (address.kind === "directory") return false;
      yield* protectSelectedWorkspaceEntry(output.path, selected);
      yield* fs.remove(address.entryPath);
      yield* recordRemoval;
    }
    const unit =
      output.extensionType === "skill" ? "skill-parent-directories" : "subagent-parent-directories";
    yield* (yield* NativeWriteAuthority).retireCreatedDirectories({
      path: address.entryPath,
      unit: JSON.stringify([unit, address.entryPath]),
    });
    // unlink/remove completed on this specific entry. Copied-directory retirement
    // can preserve the original directory around its foreign contents.
    return output.proof !== "copied-directory-receipt";
  }).pipe(
    Effect.mapError((error) =>
      cleanupFailure(`Failed to remove managed agent artifact: ${output.path}`, error),
    ),
  );

const observeCleanup = (args: ReconcileAgentOutputsArgs) =>
  Effect.gen(function* () {
    const authority =
      args.authority ??
      (yield* captureAgentOutputAuthority().pipe(
        Effect.mapError((cause) =>
          cleanupFailure("Cannot establish native output ownership", cause),
        ),
      ));
    const authorizedArgs = { ...args, authority };
    // Only an inventory this call made lends its skill resolutions to the
    // classification below; a prepared inventory's read phase is not extended.
    const prepared = args.dryRun === true ? args.preparedInventory : undefined;
    const before = prepared ?? (yield* inventory(authorizedArgs, { retainSkillLocations: true }));
    const observedSkillLocations = prepared === undefined ? before.skillLocations : undefined;
    const location = yield* WorkspaceLocation;
    const selected = (output: AgentOutputObservation) =>
      args.subjects === undefined ||
      args.subjects.some(
        (subject) =>
          subject.type === output.extensionType &&
          subject.name === (output.extensionName ?? output.entryName),
      );
    const fs = yield* FileSystem.FileSystem;
    const posture = yield* ManagedOutputOverrides;
    // Reading the rows decodes the lockfile, so a lockfile this CLI cannot
    // read refuses before any native output is removed.
    const rows = recordedManagedOutputRows(
      (yield* LockfileReader.lockfile.pipe(
        Effect.mapError((cause) => cleanupFailure("Cannot read recorded projections", cause)),
      )).projections,
      "subagents",
    );
    // The physical scope root, resolved live by this call's first residue
    // decision and keying every later one; no decision, no resolution.
    const physicalScopeRoot = yield* Effect.cached(resolveNativeReferent(location.baseDir));
    const residueDecision = (output: AgentOutputObservation) =>
      Effect.gen(function* () {
        const unit = yield* physicalScopeRoot.pipe(
          Effect.flatMap((root) => scopeUnitPathBeneath(root, output.path)),
          Effect.mapError((cause) =>
            cleanupFailure("Cannot locate a recorded Subagent output", cause),
          ),
        );
        const recorded = Option.flatMap(unit, (key) => Option.fromUndefinedOr(rows.get(key)));
        if (Option.isNone(unit) || Option.isNone(recorded))
          return { _tag: "unrecorded" } satisfies SubagentResidueDecision;
        const decision = yield* decideOutputDeletion({
          source: { fileSystem: fs, path: output.path },
          bytes: yield* readFileStringIfPresent(fs, output.path).pipe(
            Effect.mapError((cause) =>
              cleanupFailure(`Cannot read recorded Subagent output: ${output.path}`, cause),
            ),
          ),
          recorded,
          expectedRender: Option.none(),
          discardModified: args.discardModified === true,
        });
        const rowChange = { kind: "subagents", path: unit.value, row: undefined } as const;
        return decision._tag === "delete"
          ? ({ _tag: "delete", rowChange } satisfies SubagentResidueDecision)
          : ({
              _tag: "retain",
              rowChange,
              reason: retainedOutputDetail(output.path, decision.reason, posture),
            } satisfies SubagentResidueDecision);
      });
    const residue = before.ownedResidue.filter(
      (output) =>
        selected(output) &&
        output.extensionType !== "mcp-server" &&
        output.extensionType !== "hook",
    );
    const decisions = new Map<AgentOutputObservation, SubagentResidueDecision>();
    for (const output of residue)
      if (output.extensionType === "subagent")
        decisions.set(output, yield* residueDecision(output));
    const candidates = residue.filter((output) => {
      const decision = decisions.get(output);
      return decision === undefined || decision._tag === "delete";
    });
    const rowChanges = [...decisions.values()].flatMap((decision) =>
      decision._tag === "unrecorded" ? [] : [decision.rowChange],
    );
    const warnings = [...decisions.values()].flatMap((decision) =>
      decision._tag === "retain" ? [decision.reason] : [],
    );
    const diagnostics = before.diagnostics.filter(
      (diagnostic) =>
        args.subjects === undefined ||
        args.subjects.some((subject) => subject.type === diagnostic.extensionType),
    );
    const unverifiedLocations = diagnostics.map((diagnostic): NativeLocationOutcome => {
      const reason = nativeConfigObservationReason(diagnostic);
      warnings.push(`Preserved ${diagnostic.address.path}: ${reason}.`);
      return {
        scope: location.scope,
        address: diagnostic.address,
        aliases: diagnostic.aliases,
        configuredConsumers: diagnostic.claimantAgentIds.filter((agentId) =>
          args.desiredAgentIds.has(agentId),
        ),
        potentialReaders: diagnostic.claimantAgentIds.filter(
          (agentId) => !args.desiredAgentIds.has(agentId),
        ),
        policyReasons: [],
        ownership: "unverified",
        state: "unverified",
        mechanism: "structured-entry",
        availability: [],
        reason,
      };
    });
    const retainedReason = (output: AgentOutputObservation | undefined): string | undefined => {
      if (output === undefined) return undefined;
      const decision = decisions.get(output);
      if (decision === undefined) return undefined;
      return decision._tag === "unrecorded"
        ? retainedOutputDetail(output.path, "unrecorded", posture)
        : decision._tag === "retain"
          ? decision.reason
          : undefined;
    };
    const retainedNative = before.outputs.filter(
      (output) =>
        selected(output) &&
        (output.extensionType === "mcp-server" || output.extensionType === "hook"),
    );
    const nativeRetentions = retainedNative.flatMap(
      (output): ReadonlyArray<NativeLocationOutcome> =>
        output.nativeAddress === undefined
          ? []
          : [
              {
                scope: location.scope,
                address: output.nativeAddress,
                aliases: [output.containerPath],
                configuredConsumers: output.claimantAgentIds.filter((agentId) =>
                  args.desiredAgentIds.has(agentId),
                ),
                potentialReaders: output.claimantAgentIds.filter(
                  (agentId) => !args.desiredAgentIds.has(agentId),
                ),
                policyReasons: [],
                ownership: output.ownership,
                ...(output.proof === undefined ? {} : { proof: output.proof }),
                state: "retained",
                mechanism: "structured-entry",
                availability: [],
                reason:
                  "Native registrations remain in place; absence from declarations or agent membership does not authorize cleanup or stop execution.",
              },
            ],
    );
    const guardedRetentions = residue.filter((output) => !candidates.includes(output));
    const preservedPaths = [
      ...new Set([
        ...[...before.unownedFootprints, ...retainedNative, ...guardedRetentions].map(
          ({ path }) => path,
        ),
        ...diagnostics.map((diagnostic) => diagnostic.address.path),
      ]),
    ].sort();
    const agents = yield* CodingAgentRepository.all;
    const observedArtifacts = yield* Effect.forEach(
      ["skill", "subagent"] as const,
      (extensionType) =>
        Effect.gen(function* () {
          const outputs = before.outputs.filter(
            (output) => output.extensionType === extensionType && selected(output),
          );
          const facts = yield* nativeArtifactLocationOutcomes({
            workspaceRoot: location.baseDir,
            scope: location.scope,
            agents,
            configuredAgentIds: args.desiredAgentIds,
            sharedSkillPolicy: extensionType === "skill",
            ...(extensionType === "skill" && observedSkillLocations !== undefined
              ? { locationSet: observedSkillLocations }
              : {}),
            targets: outputs.map((output) => ({
              path: output.path,
              kind: output.proof === "copied-directory-receipt" ? "skill" : extensionType,
              state: candidates.includes(output) ? "removed" : "retained",
              // The inventory just read this directory's receipt and matched its source.
              ...(output.proof === "copied-directory-receipt" &&
              observedSkillLocations !== undefined
                ? { copyReceipt: { directory: output.path, present: true } }
                : {}),
            })),
          });
          return facts.map((fact): NativeLocationOutcome => {
            const output = outputs.find(
              (output) => output.path === fact.address.path || fact.aliases.includes(output.path),
            );
            if (output?.ownership === "unowned") {
              const { proof: _proof, ...rest } = fact;
              return {
                ...rest,
                ownership: "unowned",
                state: "retained",
                reason: "Ownership is not established; the native entry is preserved.",
              };
            }
            if (fact.state !== "retained") return fact;
            const guarded = retainedReason(output);
            if (guarded !== undefined) return { ...fact, reason: guarded };
            return {
              ...fact,
              reason:
                fact.configuredConsumers.length > 0
                  ? `Still required by configured consumers: ${fact.configuredConsumers.join(", ")}.`
                  : fact.policyReasons.length > 0
                    ? "Still required by AXM's shared skills policy; no configured agents read this location."
                    : "The native entry remains desired.",
            };
          });
        }),
    ).pipe(
      Effect.mapError((cause) =>
        cleanupFailure("Cannot observe native artifact reconciliation", cause),
      ),
    );
    const retainedLocations = [
      ...unverifiedLocations,
      ...nativeRetentions,
      ...observedArtifacts.flat().filter((unit) => unit.state === "retained"),
    ];
    const preview = {
      removedPaths: [...new Set(candidates.map(({ path }) => path))].sort(),
      preservedPaths,
      nativeLocations: combineNativeLocationOutcomes([
        ...unverifiedLocations,
        ...nativeRetentions,
        ...observedArtifacts.flat(),
      ]),
      rowChanges,
      warnings,
    };
    const artifactBefore = observedArtifacts.map((locations) =>
      locations.filter((unit) => unit.state === "removed"),
    );
    return { authorizedArgs, before, candidates, retainedLocations, preview, artifactBefore };
  });

/** Converge all AXM-owned per-agent outputs on desired workspace state. */
export const reconcileAgentOutputs = (
  args: ReconcileAgentOutputsArgs,
): Effect.Effect<
  ReconcileAgentOutputsResult,
  WorkspaceSyncCleanupFailure,
  | CodingAgentRepository
  | FileSystem.FileSystem
  | Path.Path
  | SettingsReader
  | DesiredStateReader
  | WorkspaceLocation
  | NativeWriteAuthority
  | LockfileReader
  | WorkspaceOperations
  | NativeEntryRemoval
> =>
  Effect.gen(function* () {
    const observation = observeCleanup(args);
    const { authorizedArgs, before, candidates, retainedLocations, preview, artifactBefore } =
      yield* args.dryRun === true
        ? prepareWorkspaceRead(observation, "observations")
        : verifyWorkspaceRead(observation).pipe(Effect.withSpan("Sync.authorizeCleanup"));
    if (args.dryRun === true || candidates.length === 0) return preview;
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const location = yield* WorkspaceLocation;
    const nativeLocations: NativeLocationOutcome[] = [...retainedLocations];
    const unlinked = new Set<string>();
    for (const output of candidates) {
      if (output.extensionType === "skill" || output.extensionType === "subagent") {
        const removed = yield* removeOwnedFile(
          fs,
          output,
          location.baseDir,
          nativeAuthorityRoots(
            path,
            { workspaceRoot: location.baseDir, scope: location.scope },
            location.nativeDirectoryInputs,
          ),
        );
        if (removed) unlinked.add(output.path);
      }
    }
    const retainedOwned = before.outputs.filter(
      (output) => output.desired && output.ownership === "owned",
    );
    const { retiredLocations, after } = yield* verifyWorkspaceRead(
      Effect.gen(function* () {
        const retiredLocations = yield* retiredNativeArtifactLocationOutcomes(
          artifactBefore.flat(),
        ).pipe(
          Effect.mapError((cause) =>
            cleanupFailure("Cannot observe withdrawn native artifacts", cause),
          ),
        );
        const removed = new Set(
          retiredLocations
            .filter((unit) => unit.ownership === "absent")
            .flatMap((unit) => [unit.address.path, ...unit.aliases]),
        );
        const needsInventory =
          retainedOwned.length > 0 || candidates.some((output) => !removed.has(output.path));
        // Native entry inspection already proved these exact withdrawals. Only surviving entries need classification.
        return {
          retiredLocations,
          after: needsInventory ? yield* inventory(authorizedArgs) : undefined,
        };
      }),
    ).pipe(Effect.withSpan("Sync.verifyCleanup"));
    nativeLocations.push(...retiredLocations);
    // Membership changes must verify entries retained for remaining consumers,
    // including read-only additional paths, before publishing the transition.
    if (after === undefined)
      return { ...preview, nativeLocations: combineNativeLocationOutcomes(nativeLocations) };
    for (const retained of retainedOwned) {
      if (
        !after.outputs.some(
          (output) =>
            output.extensionType === retained.extensionType &&
            output.path === retained.path &&
            output.entryName === retained.entryName &&
            output.ownership === "owned" &&
            output.desired,
        )
      ) {
        return yield* cleanupFailure(
          `Required native output disappeared during reconciliation: ${retained.path}`,
          undefined,
        );
      }
    }
    // An entry observed after a successful unlink is a new entry. It cannot
    // inherit ownership just because its link text or file content is identical.
    const reappeared = new Set(
      retiredLocations
        .filter((unit) => unit.state === "retained")
        .flatMap((unit) => [unit.address.path, ...unit.aliases])
        .filter((file) => unlinked.has(file)),
    );
    for (const retired of candidates) {
      if (
        !reappeared.has(retired.path) &&
        after.outputs.some(
          (output) =>
            output.extensionType === retired.extensionType &&
            output.path === retired.path &&
            output.entryName === retired.entryName &&
            output.ownership === "owned" &&
            !output.desired,
        )
      ) {
        return yield* cleanupFailure(
          `Owned native output remains after retirement: ${retired.path}`,
          undefined,
        );
      }
    }
    const remaining = new Set(
      after.outputs.map(
        (output) => `${output.extensionType}\u0000${output.path}\u0000${output.entryName}`,
      ),
    );
    const removedPaths = candidates
      .filter(
        (output) =>
          !remaining.has(`${output.extensionType}\u0000${output.path}\u0000${output.entryName}`),
      )
      .map(({ path: outputPath }) => outputPath);
    return {
      removedPaths: [...new Set(removedPaths)].sort(),
      preservedPaths: [...new Set([...preview.preservedPaths, ...reappeared])].sort(),
      ...(nativeLocations.length === 0
        ? {}
        : { nativeLocations: combineNativeLocationOutcomes(nativeLocations) }),
      rowChanges: preview.rowChanges,
      warnings: preview.warnings,
    };
  });
