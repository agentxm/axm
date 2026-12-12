import type { RegistryClientFactory } from "@agentxm/registry-client";
import { NativeEntryRemoval } from "../locations/index.js";
/**
 * @agentxm/workspace-kernel/workspace-state environment-backed composition.
 *
 * The workspace-state layers every entry point composes: the resolved
 * location, the narrow reader and writer services over it, the workspace
 * transaction scope anchored to its paths. Only application composition roots and named
 * test-support modules import this module; feature logic keeps the services
 * in its Effect environment.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Context from "effect/Context";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Option from "effect/Option";
import { nativeAuthorityRoots } from "../locations/index.js";

import { WorkspaceTransactionScope, type WorkspaceFileWriteLocks } from "../settlement/index.js";
import { WorkspaceTransactionScopeLive as TransactionScopeLive } from "../settlement/live.js";
import { FilesystemPackManifests } from "./workspace/adapters/filesystem/pack-manifests.js";
import { FilesystemWorkspaceDocuments } from "./workspace/adapters/filesystem/documents.js";
import {
  AcceptedResolutionWriter,
  AcceptedResolutionWriterLive,
} from "./workspace/accepted-resolution-writer.js";
import { DesiredStateReader, DesiredStateReaderLive } from "./workspace/desired-state-reader.js";
import { DesiredStateWriter, DesiredStateWriterLive } from "./workspace/desired-state-writer.js";
import { ExtensionPaths, ExtensionPathsLive } from "./workspace/extension-paths-service.js";
import { LockfileReader, LockfileReaderLive } from "./workspace/lockfile-reader.js";
import {
  WorkspaceLocation,
  makeWorkspaceLocation,
  resolveWorkspaceRoot,
} from "./workspace/location.js";
import {
  resolveProjectWorkspaceStatePaths,
  resolveUserWorkspaceLayout,
} from "./workspace/layout.js";
import { resolveUserHome } from "./workspace/paths.js";
import { createDefaultSettings } from "./desired/settings/settings.js";
import { readSettingsBytes, decodeSettingsDocument } from "./desired/settings/read.js";
import { type WorkspaceStateError, type WorkspaceStateOptions } from "./workspace/contracts.js";
import { initializedSettings } from "./workspace/initialized-documents.js";
import { currentWorkspaceReadPhase, workspaceReadPhaseFor } from "./workspace/read-phase.js";
import {
  SettingsReader,
  SettingsReaderLive,
  readConfiguredSourceSelection,
} from "./workspace/settings-reader.js";
import { SettingsWriter, SettingsWriterLive } from "./workspace/settings-writer.js";
import { WorkspaceStateShared, makeWorkspaceStateShared } from "./workspace/shared.js";
import { WorkspaceRecords, WorkspaceRecordsLive } from "./workspace/workspace-records.js";

import { WorkspaceOperations } from "./workspace/workspace-operations.js";
import { WorkspaceOperationsLive } from "./workspace/read-view.js";
import type { SourceConfigurationSnapshot } from "./workspace/registry-selection.js";

export type { WorkspaceStateOptions } from "./workspace/contracts.js";

/** The resolved location of the selected workspace scope. */
export const WorkspaceLocationLive = (
  options: WorkspaceStateOptions,
): Layer.Layer<WorkspaceLocation, WorkspaceStateError, FileSystem.FileSystem | Path.Path> =>
  Layer.effect(WorkspaceLocation, makeWorkspaceLocation(options));

/** The narrow reader and writer services over one workspace location. */
export type WorkspaceStateServices =
  | WorkspaceOperations
  | WorkspaceLocation
  | SettingsReader
  | LockfileReader
  | DesiredStateReader
  | WorkspaceRecords
  | ExtensionPaths
  | SettingsWriter
  | AcceptedResolutionWriter
  | DesiredStateWriter;

const stateServicesOver = (
  location: Layer.Layer<WorkspaceLocation, WorkspaceStateError, FileSystem.FileSystem | Path.Path>,
): Layer.Layer<
  WorkspaceStateServices,
  WorkspaceStateError,
  | FileSystem.FileSystem
  | Path.Path
  | WorkspaceFileWriteLocks
  | NativeEntryRemoval
  | RegistryClientFactory
> => {
  // The shared write mutex is composition-internal: one instance (the
  // layer is memoized by reference within a build) provided to every service
  // that needs it and never published to consumers.
  const shared = Layer.effect(WorkspaceStateShared, makeWorkspaceStateShared);
  const documents = Layer.provideMerge(FilesystemWorkspaceDocuments, location);
  const base = Layer.provideMerge(
    Layer.provide(DesiredStateReaderLive, FilesystemPackManifests),
    Layer.provideMerge(SettingsReaderLive, documents),
  );
  const readers = Layer.provideMerge(
    WorkspaceRecordsLive,
    Layer.provideMerge(LockfileReaderLive, base),
  );
  const withViews = Layer.provideMerge(
    Layer.provide(WorkspaceOperationsLive, FilesystemPackManifests),
    readers,
  );
  const withPaths = Layer.provideMerge(ExtensionPathsLive, withViews);
  const services = Layer.provideMerge(
    Layer.provide(
      Layer.mergeAll(SettingsWriterLive, AcceptedResolutionWriterLive, DesiredStateWriterLive),
      shared,
    ),
    withPaths,
  );
  // Each constructed workspace owns its service graph. Static reader layers
  // must not reuse another workspace's captured ports in a shared MemoMap.
  // The suspended outer layer still shares this graph among its consumers.
  return Layer.suspend(() => Layer.fresh(services));
};

/**
 * Every workspace-state service without a transaction scope. Compose a scope beside it: the
 * production one from `layer`, or a memory one from `./testing`.
 */
export const WorkspaceStateLive = (
  options: WorkspaceStateOptions,
): Layer.Layer<
  WorkspaceStateServices,
  WorkspaceStateError,
  | FileSystem.FileSystem
  | Path.Path
  | WorkspaceFileWriteLocks
  | NativeEntryRemoval
  | RegistryClientFactory
> => stateServicesOver(WorkspaceLocationLive(options));

/** The production transaction scope over the located workspace's paths. */
const WorkspaceTransactionScopeLive: Layer.Layer<
  WorkspaceTransactionScope,
  never,
  WorkspaceLocation | FileSystem.FileSystem | Path.Path | NativeEntryRemoval
> = Layer.unwrap(
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const path = yield* Path.Path;
    return TransactionScopeLive({
      workspaceDir: location.runtimeDir,
      nativeRoot: location.baseDir,
      nativeRoots: nativeAuthorityRoots(
        path,
        { workspaceRoot: location.baseDir, scope: location.scope },
        location.nativeDirectoryInputs,
      ),
      settingsPath: location.settingsPath,
      lockPath: location.lockPath,
    });
  }),
);

/**
 * The composed workspace layer every entry point provides: the state
 * services and the production transaction scope.
 */
export const layer = (
  options: WorkspaceStateOptions,
): Layer.Layer<
  WorkspaceStateServices | WorkspaceTransactionScope,
  WorkspaceStateError,
  | FileSystem.FileSystem
  | Path.Path
  | WorkspaceFileWriteLocks
  | NativeEntryRemoval
  | RegistryClientFactory
> => Layer.provideMerge(Layer.fresh(WorkspaceTransactionScopeLive), WorkspaceStateLive(options));

/** Registry selection needs the two settings documents, including their strict decoding and provenance. */
export const makeProjectSourceConfigurationReader = (args: {
  readonly projectRoot: WorkspaceStateOptions["projectRoot"];
  readonly builtInSources: NonNullable<WorkspaceStateOptions["builtInSources"]>;
}) =>
  Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), (services) => {
    const fs = Context.get(services, FileSystem.FileSystem);
    const path = Context.get(services, Path.Path);
    const config = Context.get(services, ConfigProvider.ConfigProvider);
    const invocation = <A, E>(body: Effect.Effect<A, E, FileSystem.FileSystem | Path.Path>) =>
      body.pipe(
        Effect.provide(services),
        Effect.provideService(ConfigProvider.ConfigProvider, config),
      );
    return Effect.gen(function* () {
      const active = yield* currentWorkspaceReadPhase;
      // An authorized Registry request installs its invocation-owned wire filesystem. It can
      // still select the working documents of the operation that asked for that very Registry.
      const callerFs = Option.getOrUndefined(yield* Effect.serviceOption(FileSystem.FileSystem));
      const phase =
        active === undefined
          ? undefined
          : yield* workspaceReadPhaseFor(active.location).pipe((read) =>
              callerFs === fs && active.sourceFileSystem === fs
                ? Effect.provideService(read, FileSystem.FileSystem, active.fileSystem)
                : read,
            );
      const working =
        phase?.sourceFileSystem === fs &&
        phase.path === path &&
        phase.location.observationView?.kind !== "git-index" &&
        phase.location.initialSettings === undefined
          ? phase
          : undefined;
      const root =
        working?.location.projectRoot === args.projectRoot
          ? args.projectRoot
          : yield* invocation(resolveWorkspaceRoot(args.projectRoot));
      const userHome = yield* invocation(resolveUserHome());
      const project = resolveProjectWorkspaceStatePaths(path, root);
      const user = yield* invocation(resolveUserWorkspaceLayout(userHome));
      const compatible =
        working?.location.projectRoot === root && working.location.userHome === userHome
          ? working.documents
          : undefined;
      const location = Option.getOrUndefined(yield* Effect.serviceOption(WorkspaceLocation));
      const initial =
        location?.projectRoot === root && location.userHome === userHome
          ? location[initializedSettings]
          : undefined;
      const settingsAt = (scope: "project" | "user" = "project") => {
        const file = scope === "user" ? user.settingsPath : project.settingsPath;
        const fresh = decodeSettingsDocument(readSettingsBytes({ fs, settingsPath: file }));
        const read =
          initial?.fileSystem === fs && initial.path === path
            ? initial.read(scope, file, fresh)
            : fresh;
        return read.pipe(Effect.map(Option.getOrElse(createDefaultSettings)));
      };
      const selected =
        compatible === undefined
          ? yield* invocation(
              readConfiguredSourceSelection({ settings: settingsAt }, args.builtInSources, false),
            )
          : yield* readConfiguredSourceSelection(compatible, args.builtInSources, true);
      return {
        project: { path: project.settingsPath, settings: selected.project },
        user: { path: user.settingsPath, settings: selected.user },
        sources: selected.sources,
      } satisfies SourceConfigurationSnapshot;
    });
  });

/**
 * Read the selected project's source configuration once, propagating workspace document
 * failures.
 */
export const readProjectSourceConfiguration = (
  args: Parameters<typeof makeProjectSourceConfigurationReader>[0],
) => Effect.flatten(makeProjectSourceConfigurationReader(args));
