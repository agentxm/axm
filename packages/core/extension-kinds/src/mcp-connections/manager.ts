/**
 * MCP server extension manager service.
 *
 * Implements McpServer materialization. Delegates to existing
 * MCP server materialization functions and workspace service methods.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Effect from "effect/Effect";
import * as Ref from "effect/Ref";
import * as Result from "effect/Result";
import {
  DesiredStateReader,
  LockfileReader,
  SettingsReader,
  WorkspaceLocation,
  WorkspaceOperations,
  workspaceReadPhaseFor,
  WorkspaceRecords,
  type McpServerLockEntry,
  type McpServerExtensionTarget,
  computeExtensionPathsForLayout,
  acquiredPackageRelativePath,
  validateExactResolvedVersion,
  acceptedCanonicalObservationCapturing,
  acceptedCanonicalObservationPath,
  acceptedLockedResolutionRef,
  type CapturedManifest,
  type TreeIntegrity,
  type LockEntry,
  MaterializedTreeInvalid,
  computeMaterializedTreeIntegrity,
  computeMaterializedTreeIntegrityWalking,
  acceptedRowKey,
  desiredMcpSourceKey,
  McpSourceKey,
  registrySourceLockFields,
} from "@agentxm/workspace-kernel/workspace-state";

import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import {
  McpAgentSyncRefused,
  McpInstallStateMissing,
  McpCanonicalPathUnsafe,
  McpWorkspacePackageInvalid,
} from "./errors.js";
import { installMcpServer } from "./install/install-operation.js";
import {
  inspectDesiredMcpServer,
  inspectAcceptedPackageRetirement,
} from "@agentxm/workspace-kernel/projection";
import {
  McpConfigIoFailed,
  McpConfigInvalid,
  McpSharedTargetConflict,
  removeMcpServerFromAgents,
} from "@agentxm/workspace-kernel/agent-adapters";
import {
  NO_MATERIALIZATION_OBSERVATION,
  McpServerManager,
  type McpServerManagerService,
  type McpServerMaterializationFacts,
  acquireCanonicalForRef,
  makeBaseManagerMembers,
  listMaterializableFromDisk,
} from "@agentxm/workspace-kernel/materialization";
import type {
  McpServerExtensionRef,
  RegistryMcpServerRef,
} from "@agentxm/extension-model/unstable/extensions/refs/mcp-server";
import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
import { combineNativeLocationOutcomes } from "@agentxm/workspace-kernel/locations";
import { fromFileLocation, isNotFound } from "@agentxm/host-primitives";
import {
  isPathSafe,
  makeWorkspaceRelativeSourcePath,
} from "@agentxm/extension-model/unstable/path-types";
import { buildExternalMcpServerLockEntry } from "./lock-entry-builder.js";
import {
  retireCanonicalDirectory,
  observeSourceRefContentKey,
} from "@agentxm/workspace-kernel/acquisition";

// Compare the actual staged copy. Copying preserves file modes but creates
// directories under the current umask, which may differ from the source.
const validateLocalRepair = (destination: string, accepted: TreeIntegrity) =>
  Effect.fnUntraced(function* (staged: string) {
    if ((yield* computeMaterializedTreeIntegrity(staged)) !== accepted)
      return yield* new MaterializedTreeInvalid({
        root: destination,
        reason: "The local package does not reproduce the accepted content",
      });
    const fs = yield* FileSystem.FileSystem;
    const entry = yield* fs.lstat(destination).pipe(Effect.result);
    if (Result.isFailure(entry)) {
      if (isNotFound(entry.failure)) return;
      return yield* entry.failure;
    }
    if (
      entry.success.type === "Directory" &&
      entry.success.mode === (yield* fs.lstat(staged)).mode
    ) {
      const { integrity, walk } = yield* computeMaterializedTreeIntegrityWalking(destination);
      if (
        Option.isSome(walk) &&
        (yield* computeMaterializedTreeIntegrity(staged, walk.value)) === integrity
      )
        return;
    }
    return yield* new MaterializedTreeInvalid({
      root: destination,
      reason:
        "The retained package has changed; restore its accepted content before adding a component",
    });
  });

// Build lock entry from registry ref
const buildMcpServerLockEntry = (
  ref: RegistryMcpServerRef,
  treeIntegrity: TreeIntegrity,
): McpServerLockEntry =>
  registrySourceLockFields({
    source: ref.source,
    owner: ref.owner,
    name: ref.name,
    version: decodeVersionSync(ref.version),
    integrity: Option.getOrElse(ref.integrity, () => ""),
    publisherBindingId: ref.publisherBindingId,
    treeIntegrity,
  });

// -----------------------------------------------------------------------------
// Live Layer
// -----------------------------------------------------------------------------

export const McpServerManagerLive = Layer.effect(
  McpServerManager,
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const operations = yield* WorkspaceOperations;
    const settings = yield* SettingsReader;
    const lockfile = yield* LockfileReader;
    const desiredState = yield* DesiredStateReader;
    const records = yield* WorkspaceRecords;
    const currentLayout = () => Ref.getUnsafe(location.layout);
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const baseDir = location.baseDir;

    const acquired = (
      treeIntegrity: Option.Option<TreeIntegrity>,
      capturedManifest?: Option.Option<CapturedManifest>,
    ): McpServerMaterializationFacts => ({
      observation: NO_MATERIALIZATION_OBSERVATION,
      treeIntegrity,
      removal: Option.none(),
      ...(capturedManifest === undefined ? {} : { capturedManifest }),
    });

    const materializeInstall: McpServerManagerService["materializeInstall"] = Effect.fn(
      "McpServerManager.materializeInstall",
    )(function* ({ ref, force, nativeInsertionEligible }) {
      if (ref.refType === "workspace") {
        const expected = computeExtensionPathsForLayout(
          path.join,
          currentLayout(),
          ref,
          "mcps",
          ref.name,
        ).canonicalPath;
        if (ref.scope !== location.scope || path.resolve(ref.location) !== path.resolve(expected)) {
          return yield* new McpWorkspacePackageInvalid({
            serverName: ref.server.name,
            location: ref.location,
            fault: "outside-workspace",
          });
        }
        const exists = yield* fs.exists(ref.location).pipe(
          Effect.mapError(
            (cause) =>
              new McpWorkspacePackageInvalid({
                serverName: ref.server.name,
                location: ref.location,
                fault: "unreadable",
                cause,
              }),
          ),
        );
        if (!exists) {
          return yield* new McpWorkspacePackageInvalid({
            serverName: ref.server.name,
            location: ref.location,
            fault: "missing",
          });
        }
        return acquired(Option.none());
      }
      if (ref.refType !== "registry") {
        const canonicalPath = computeExtensionPathsForLayout(
          path.join,
          currentLayout(),
          ref,
          "mcps",
          ref.name,
        ).canonicalPath;
        let restore: LockEntry | undefined;
        if (force !== true) {
          const target = { type: "mcp-server" as const, name: ref.server.name };
          const { observed: canonical, manifest } =
            yield* acceptedCanonicalObservationCapturing(target);
          const accepted = yield* acceptedLockedResolutionRef(target);
          if (
            Option.isSome(canonical) &&
            canonical.value.accepted !== undefined &&
            (canonical.value.observation.status === "usable" || ref.refType === "local") &&
            Option.isSome(accepted) &&
            (yield* observeSourceRefContentKey(accepted.value)) ===
              (yield* observeSourceRefContentKey(ref))
          ) {
            const { status, path: root } = canonical.value.observation;
            if (status === "usable")
              return acquired(Option.some(canonical.value.accepted.treeIntegrity), manifest);
            if (
              ref.refType === "local" &&
              root === canonicalPath &&
              (status === "missing" ||
                status === "incomplete" ||
                status === "materialization-mismatch")
            )
              restore = canonical.value.accepted;
          }
        }
        return yield* Effect.scoped(
          Effect.gen(function* () {
            const materialized = yield* acquireCanonicalForRef({
              ref,
              baseDir,
              canonicalPath,
              accepted: Option.fromUndefinedOr(restore),
              ...(restore === undefined
                ? {}
                : { validate: validateLocalRepair(canonicalPath, restore.treeIntegrity) }),
              force: force === true,
              nativeInsertionEligible: nativeInsertionEligible === true,
              copyFailure: {
                code: "internal",
                detail: (target) => `Failed to retain MCP package at ${target}`,
              },
            }).pipe(
              Effect.mapError(
                (cause) =>
                  new McpWorkspacePackageInvalid({
                    serverName: ref.server.name,
                    location: ref.location,
                    fault: "unreadable",
                    cause,
                  }),
              ),
            );
            return acquired(Option.some(materialized.treeIntegrity));
          }),
        );
      }

      const registryRef = ref;
      yield* validateExactResolvedVersion(
        `mcpServers.${registryRef.server.name}.resolvedVersion`,
        registryRef.version,
      );
      yield* Effect.fromResult(
        acquiredPackageRelativePath(registryRef, "mcps", registryRef.name),
      ).pipe(
        Effect.mapError(
          () =>
            new McpCanonicalPathUnsafe({
              serverName: registryRef.name,
              canonicalPath: path.join(
                currentLayout().acquiredRoot,
                registryRef.owner,
                "mcps",
                registryRef.name,
              ),
            }),
        ),
      );
      const canonicalPath = computeExtensionPathsForLayout(
        path.join,
        currentLayout(),
        registryRef,
        "mcps",
        registryRef.name,
      ).canonicalPath;
      if (!isPathSafe(path, baseDir, canonicalPath)) {
        return yield* new McpCanonicalPathUnsafe({
          serverName: registryRef.name,
          canonicalPath,
        });
      }

      const lockedEntry = yield* lockfile.entry(
        "mcp-server",
        McpSourceKey.encode({
          kind: "registry",
          endpoint: registryRef.source.location,
          owner: registryRef.owner,
          name: registryRef.server.name,
        }),
      );
      const packageContent = yield* acquireCanonicalForRef({
        ref: registryRef,
        baseDir,
        canonicalPath,
        accepted: lockedEntry,
        force: force === true,
        nativeInsertionEligible: nativeInsertionEligible === true,
        copyFailure: {
          code: "internal",
          detail: (target) => `Failed to copy MCP server package files to ${target}`,
        },
      });
      return acquired(Option.some(packageContent.treeIntegrity));
    });

    const makeMaterializeRemoval = (
      retainCanonical: boolean,
    ): McpServerManagerService["materializeUninstall"] =>
      Effect.fn("McpServerManager.materializeRemoval")(function* ({ target, nativeCleanup }) {
        const graph = yield* desiredState.graph();
        const desiredNode = graph.nodes.find(
          (node) => node.type === "mcp-server" && node.name === target.name,
        );
        const sourceKey =
          desiredNode === undefined || desiredNode.authority === "inline"
            ? Option.none<McpSourceKey>()
            : desiredMcpSourceKey(desiredNode.identity);
        const closure = Option.getOrUndefined(
          Option.flatMap(sourceKey, (key) =>
            Option.fromUndefinedOr(
              graph.mcpSourceClosures.find((candidate) => McpSourceKey.equals(candidate.key, key)),
            ),
          ),
        );
        const retainShared =
          closure !== undefined && closure.localNames.some((name) => name !== target.name);
        const configuredAgents = yield* settings.configuredAgents;
        const outcomes =
          nativeCleanup === "retain"
            ? []
            : yield* removeMcpServerFromAgents(configuredAgents, {
                nativeDirectoryInputs: location.nativeDirectoryInputs,
                workspaceRoot: baseDir,
                scope: location.scope,
                serverName: target.name,
                disableOnly: retainCanonical,
              });
        if (
          !outcomes.every((outcome) => outcome._tag === "success" || outcome._tag === "unsupported")
        ) {
          return yield* new McpAgentSyncRefused({
            serverName: target.name,
            fault: "failed",
            agentIds: configuredAgents,
          });
        }
        const withdrawn: McpServerMaterializationFacts = {
          observation: {
            ...NO_MATERIALIZATION_OBSERVATION,
            nativeLocations: combineNativeLocationOutcomes(
              outcomes.flatMap((outcome) =>
                "targets" in outcome
                  ? (outcome.targets ?? []).flatMap((native) =>
                      native.nativeLocation === undefined ? [] : [native.nativeLocation],
                    )
                  : [],
              ),
            ),
          },
          treeIntegrity: Option.none(),
          removal: Option.some({
            resolutionKey:
              desiredNode === undefined ? Option.none<string>() : acceptedRowKey(desiredNode),
            retainShared,
          }),
        };

        if (retainCanonical || retainShared) return withdrawn;
        const retirement = yield* operations.prepare(
          "observations",
          inspectAcceptedPackageRetirement(target),
        );
        if (Option.isSome(retirement)) {
          const { directory, references: retained } = retirement.value;
          if (retained.length > 0)
            return yield* new McpConfigInvalid({
              detail: `Cannot remove MCP package while native registrations still reference it at ${retained.join(", ")}. Remove those exact registrations explicitly, then retry uninstall.`,
            });
          yield* retireCanonicalDirectory(directory).pipe(
            Effect.mapError(
              (cause) =>
                new McpConfigIoFailed({
                  detail: `Failed to remove MCP server package: ${directory}`,
                  cause,
                }),
            ),
          );
        }
        return withdrawn;
      });
    const materializeUninstall = makeMaterializeRemoval(false);
    const materializeDeactivate = makeMaterializeRemoval(true);

    /**
     * Every desired MCP connection's per-agent outcome, judged from the
     * desired-state graph: a Pack-supplied member is judged exactly as a
     * settings-declared one, and the presence of a raw settings entry decides
     * nothing.
     */
    const configuredAgentOutcomes: McpServerManagerService["configuredAgentOutcomes"] = (
      state,
      proposedGraph,
      selection,
    ) =>
      Effect.gen(function* () {
        const phase = yield* workspaceReadPhaseFor(location);
        const currentSettings = phase?.readers.settings ?? settings;
        const configuredAgentIds = yield* currentSettings.configuredAgents;
        const entries = yield* currentSettings.entries("mcp-server");
        const graph = proposedGraph ?? (yield* (phase?.readers.desired ?? desiredState).graph());
        const nodes = graph.nodes.filter(
          (node) =>
            node.type === "mcp-server" &&
            (state === "projected" || node.enabled) &&
            (selection === undefined || selection.names.includes(node.name)),
        );
        return (yield* Effect.forEach(
          nodes,
          (node) =>
            Effect.gen(function* () {
              // Only the canonical root reaches the inspection, and the root
              // an observation reports never depends on the content it reads.
              const canonical =
                node.authority === "inline"
                  ? Option.none<string>()
                  : yield* acceptedCanonicalObservationPath({
                      type: "mcp-server",
                      name: node.name,
                      desired: node,
                    });
              const { outcomes, conflict } = yield* inspectDesiredMcpServer({
                nativeDirectoryInputs: location.nativeDirectoryInputs,
                workspaceRoot: baseDir,
                scope: location.scope,
                agentIds: configuredAgentIds,
                node,
                entry: entries[node.name],
                canonicalPaths: Option.match(canonical, {
                  onNone: () => [],
                  onSome: (value) => [value],
                }),
                state,
              });
              // No write can make a conflicting shared target current, so the
              // outcome is a refusal, not a projection to plan.
              if (Option.isSome(conflict)) {
                return yield* new McpSharedTargetConflict({ reason: conflict.value });
              }
              return outcomes;
            }),
          { concurrency: 16 },
        )).flat();
      });

    const service: McpServerManagerService = {
      ...makeBaseManagerMembers({
        location,
        type: "mcp-server",
        spanPrefix: "McpServerManager",
        records,
        settings,
        materializeInstall,
      }),
      materializeInstall,
      acquireCanonical: materializeInstall,
      isConfigured: Effect.fn("McpServerManager.isConfigured")(function* ({ target }) {
        const phase = yield* workspaceReadPhaseFor(location);
        const configured = yield* (phase?.readers.settings ?? settings).entries("mcp-server");
        return configured[target.name] !== undefined;
      }),
      listMaterializable: () =>
        Effect.gen(function* () {
          const phase = yield* workspaceReadPhaseFor(location);
          return yield* listMaterializableFromDisk({
            type: "mcp-server",
            records: phase?.records ?? records,
            env: {
              fs: phase?.fileSystem ?? fs,
              path,
              scope: location.scope,
              layout: currentLayout(),
            },
          });
        }),
      materializeUninstall,
      materializeDeactivate,
      configuredAgentOutcomes,

      acceptedResolution: Effect.fn("McpServerManager.acceptedResolution")(function* ({
        ref,
        materialization,
      }: {
        readonly ref: McpServerExtensionRef;
        readonly materialization: Option.Option<McpServerMaterializationFacts>;
      }) {
        if (ref.refType === "workspace") return Option.none();
        const treeIntegrity = materialization.pipe(Option.flatMap((facts) => facts.treeIntegrity));
        if (Option.isNone(treeIntegrity)) {
          return yield* new McpInstallStateMissing({ name: ref.server.name });
        }
        if (ref.refType === "registry") {
          const entry = buildMcpServerLockEntry(ref, treeIntegrity.value);
          return Option.some({
            key: McpSourceKey.encode({
              kind: "registry",
              endpoint: ref.source.location,
              owner: ref.owner,
              name: ref.server.name,
            }),
            entry,
          });
        }
        const entry = buildExternalMcpServerLockEntry({
          ref,
          treeIntegrity: treeIntegrity.value,
          localPath:
            ref.refType === "local"
              ? makeWorkspaceRelativeSourcePath(path, baseDir, fromFileLocation(ref.location))
              : Option.none(),
        });
        return Option.some({ key: McpSourceKey.fromLockEntry(entry), entry });
      }),

      withdrawnResolutionKeys: ({
        materialization,
      }: {
        readonly target: McpServerExtensionTarget;
        readonly materialization: Option.Option<McpServerMaterializationFacts>;
      }) => {
        const removal = materialization.pipe(Option.flatMap((facts) => facts.removal));
        if (Option.isNone(removal)) {
          return Effect.succeed([]);
        }
        if (removal.value.retainShared || Option.isNone(removal.value.resolutionKey)) {
          return Effect.succeed([]);
        }
        return Effect.succeed([removal.value.resolutionKey.value]);
      },

      // The install operation acquires through this same manager.
      installConnection: (op) =>
        installMcpServer(op).pipe(Effect.provideService(McpServerManager, service)),
    };
    return service;
  }),
);
