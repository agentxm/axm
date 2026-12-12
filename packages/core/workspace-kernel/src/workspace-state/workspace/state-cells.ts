import { selectedDocumentGrammar } from "./initialized-documents.js";
import type { StateCellPaths } from "./read-contracts.js";
export type { StateCellPaths } from "./read-contracts.js";
/**
 * Settings and lockfile cells: the scoped read model's two authoritative
 * documents, read for either runtime directory the workspace knows about.
 * Narrow document reads use the shared loaders directly; broader records use
 * the scoped read model. Both observe fresh state and retain filesystem and
 * path dependencies until composition.
 */

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import { makeAbsolutePath } from "@agentxm/extension-model/unstable/path-types";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import { LOCKFILE_VERSION, type Lockfile } from "../desired/lockfile/schema.js";
import { createDefaultSettings } from "../desired/settings/settings.js";
import type { Settings } from "../desired/settings/schema.js";
import type { LockfileReadError } from "../desired/lockfile/errors.js";
import type { SettingsReadError } from "../desired/settings/errors.js";
import { AgentRootResolverLive } from "../observed/agent-root-resolver.js";
import type { WorkspaceRootEscape } from "../observed/errors.js";
import {
  makeWorkspaceReadModel,
  validateWorkspaceReadRoot,
  WorkspaceReadModelConfig,
  type WorkspaceReadModel,
} from "../observed/service.js";
import {
  makeScopedStateApi,
  type ScopedDocumentGrammar,
  type ScopedStateLoaders,
} from "../observed/state.js";
import { workspaceReadPhaseFor } from "./read-phase.js";
import { resolveProjectWorkspaceStatePaths, resolveUserWorkspaceLayout } from "./layout.js";
import type {
  WorkspaceLockfileReadFailure,
  WorkspaceSettingsReadFailure,
  WorkspaceStateReadFailure,
} from "./contracts.js";

const createEmptyLockfile = (): Lockfile => ({
  lockfileVersion: LOCKFILE_VERSION,
  skills: {},
});

const scopeForDir = (
  cells: StateCellPaths,
  dir: string,
  sharedScope: WorkspaceScope = cells.scope,
): WorkspaceScope =>
  dir === cells.userRuntimeDir && dir === cells.projectRuntimeDir
    ? sharedScope
    : dir === cells.userRuntimeDir
      ? "user"
      : "project";

export const readModelFor = (
  cells: StateCellPaths,
  scope: WorkspaceScope,
  loaders?: ScopedStateLoaders,
): Effect.Effect<WorkspaceReadModel, WorkspaceRootEscape, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    return yield* makeWorkspaceReadModel(
      scope,
      loaders ?? (yield* stateLoadersFor(cells, scope)),
    ).pipe(
      Effect.provide(
        Layer.mergeAll(
          Layer.succeed(WorkspaceReadModelConfig, {
            nativeDirectoryInputs: cells.nativeDirectoryInputs,
            projectRoot: cells.projectRoot,
            userHome: cells.userHome,
            allowedRoot: Option.none(),
          }),
          AgentRootResolverLive,
        ),
      ),
    );
  });

/** Fresh authoritative document cells; no agent or authored-directory inventory is needed. */
export const freshStateLoadersFor = (
  cells: StateCellPaths,
  scope: WorkspaceScope,
  grammar?: ScopedDocumentGrammar,
) =>
  Effect.gen(function* () {
    if (scope === "user" && cells.observationView?.kind === "git-index")
      return {
        settings: Effect.succeedNone,
        lockfile: Effect.succeedNone,
        settingsRaw: Effect.succeedNone,
        lockfileRaw: Effect.succeedNone,
      } satisfies ScopedStateLoaders;
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    yield* validateWorkspaceReadRoot(path, cells.projectRoot, Option.none());
    const userHome = yield* validateWorkspaceReadRoot(path, cells.userHome, Option.none());
    const paths =
      scope === "project"
        ? resolveProjectWorkspaceStatePaths(path, cells.projectRoot)
        : yield* resolveUserWorkspaceLayout(makeAbsolutePath(path, userHome));
    return yield* makeScopedStateApi(scope, {
      fs,
      path,
      ...(grammar === undefined ? {} : { grammar }),
      settingsPath: paths.settingsPath,
      lockfilePath: paths.lockPath,
      ...(cells.observationView?.kind === "git-index" ? {} : { liveWorkspace: cells }),
    });
  });

export const stateLoadersFor = (cells: StateCellPaths, scope: WorkspaceScope) =>
  Effect.gen(function* () {
    const phase = yield* workspaceReadPhaseFor(cells);
    if (phase !== undefined) return yield* phase.stateLoaders(scope);
    const grammar = selectedDocumentGrammar(
      cells,
      scope,
      yield* FileSystem.FileSystem,
      yield* Path.Path,
    );
    return yield* freshStateLoadersFor(cells, scope, grammar);
  });

/**
 * Document loaders for one logical scope, owned by a single caller that reads
 * the same scope's documents more than once within its own bounded call.
 */
type ScopeLoaders = (
  scope: WorkspaceScope,
) => Effect.Effect<ScopedStateLoaders, WorkspaceRootEscape, FileSystem.FileSystem | Path.Path>;

/**
 * The settings document of one runtime directory, when present. `loaders`
 * replaces the fresh or phase-owned loaders for a caller that owns them.
 */
export const readSettingsCell = (
  cells: StateCellPaths,
  dir: string,
  sharedScope?: WorkspaceScope,
  loaders?: ScopeLoaders,
): Effect.Effect<
  Option.Option<Settings>,
  WorkspaceSettingsReadFailure,
  FileSystem.FileSystem | Path.Path
> =>
  cells.observationView?.kind === "git-index" && scopeForDir(cells, dir, sharedScope) === "user"
    ? Effect.succeedNone
    : (loaders ?? ((scope) => stateLoadersFor(cells, scope)))(
        scopeForDir(cells, dir, sharedScope),
      ).pipe(
        Effect.flatMap((loaders) => loaders.settings),
        Effect.map((settings) =>
          Option.isNone(settings) &&
          scopeForDir(cells, dir, sharedScope) === cells.scope &&
          cells.initialSettings !== undefined
            ? Option.some(cells.initialSettings)
            : settings,
        ),
      );

/** The settings document of one runtime directory, defaulting when absent. */
export const readSettingsOrDefault = (
  cells: StateCellPaths,
  dir: string,
  sharedScope?: WorkspaceScope,
): Effect.Effect<Settings, WorkspaceSettingsReadFailure, FileSystem.FileSystem | Path.Path> =>
  readSettingsCell(cells, dir, sharedScope).pipe(
    Effect.map(Option.getOrElse(() => createDefaultSettings())),
  );

/**
 * The lockfile of one runtime directory, empty when absent. `loaders`
 * replaces the fresh or phase-owned loaders for a caller that owns them.
 */
export const readLockfileCell = (
  cells: StateCellPaths,
  dir: string,
  sharedScope?: WorkspaceScope,
  loaders?: ScopeLoaders,
): Effect.Effect<Lockfile, WorkspaceLockfileReadFailure, FileSystem.FileSystem | Path.Path> =>
  cells.observationView?.kind === "git-index" && scopeForDir(cells, dir, sharedScope) === "user"
    ? Effect.sync(createEmptyLockfile)
    : (loaders ?? ((scope) => stateLoadersFor(cells, scope)))(
        scopeForDir(cells, dir, sharedScope),
      ).pipe(
        Effect.flatMap((loaders) => loaders.lockfile),
        Effect.map(Option.getOrElse(createEmptyLockfile)),
      );

/** Run one read against the selected scope's read model. */
export const readScopedModel = <A>(
  cells: StateCellPaths,
  runtimeDir: string,
  f: (scoped: WorkspaceReadModel) => Effect.Effect<A, SettingsReadError | LockfileReadError>,
): Effect.Effect<A, WorkspaceStateReadFailure, FileSystem.FileSystem | Path.Path> =>
  readModelFor(cells, scopeForDir(cells, runtimeDir)).pipe(Effect.flatMap(f));
