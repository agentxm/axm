/**
 * Workspace location: the resolved identity of the selected workspace scope.
 *
 * One value per workspace lifetime naming the scope, its runtime state
 * directory, the two shared authoritative files, the project and user
 * runtime directories both settings sources live in, and the resolved
 * layout. The layout is a `Ref` because recording an owner replaces it for
 * the resolution that follows in the same run; only `SettingsWriter.setOwner`
 * updates it. Every narrow state service reads its paths from here.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { workspaceReadPhaseFor } from "./read-phase.js";
import { WorkspaceReads } from "./workspace-operations.js";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import { envOption, isLexicallyWithin, isNotFound } from "@agentxm/host-primitives";

import { makeAbsolutePath, type AbsolutePath } from "@agentxm/extension-model/unstable/path-types";
import {
  initializedDocuments,
  initializedSettings,
  type InitializedSettings,
  makeInitializedDocuments,
} from "./initialized-documents.js";
import {
  selectedExecutionDirectory,
  ReadableFileVersions,
  resolveNativeReferent,
} from "../../locations/index.js";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import { createDefaultSettings } from "../desired/settings/settings.js";
import type { Settings, SourceHostConfig } from "../desired/settings/schema.js";
import type { Lockfile } from "../desired/lockfile/schema.js";
import { LockfileVersionUnsupported } from "../desired/lockfile/errors.js";
import { WorkspaceNotInitialized, WorkspaceLayoutError } from "./errors.js";
import {
  resolveProjectWorkspaceLayout,
  resolveAuthoredDirectories,
  resolveProjectWorkspaceStatePaths,
  resolveUserWorkspaceLayout,
  type WorkspaceLayout,
} from "./layout.js";
import { getProjectRuntimeDir, resolveUserHome } from "./paths.js";
import type {
  WorkspaceLockfileReadFailure,
  WorkspaceStateError,
  WorkspaceStateOptions,
  WorkspaceSettingsReadFailure,
} from "./contracts.js";
import {
  freshStateLoadersFor,
  stateLoadersFor,
  readModelFor,
  readLockfileCell,
  readSettingsCell,
  type StateCellPaths,
} from "./state-cells.js";

export interface WorkspaceLocationService extends StateCellPaths {
  readonly [initializedSettings]?: InitializedSettings;
  /** Whether this is the user workspace or a project workspace. */
  readonly scope: WorkspaceScope;
  /** User home or project root that anchors scope resolution. */
  readonly baseDir: string;
  /** The selected scope's runtime `.axm` directory. */
  readonly runtimeDir: string;
  readonly settingsPath: string;
  readonly lockPath: string;
  /** The resolved layout; replaced only when an owner is recorded. */
  readonly layout: Ref.Ref<WorkspaceLayout>;
  /** Built-in registries merged behind project and user settings. */
  readonly builtInSources: ReadonlyArray<SourceHostConfig>;
}

export class WorkspaceLocation extends Context.Service<
  WorkspaceLocation,
  WorkspaceLocationService
>()("@agentxm/workspace-kernel/workspace-state/workspace/location/WorkspaceLocation") {}

interface WorkspaceScopeSelection {
  readonly scope: WorkspaceScope;
  readonly projectRoot?: string;
  readonly userHome: string;
}

/** Match explicit scope selection against the executing location before admitting its document cells. */
const scopePaths = (selection: WorkspaceScopeSelection) =>
  Effect.gen(function* () {
    yield* WorkspaceReads;
    const location = yield* WorkspaceLocation;
    const path = yield* Path.Path;
    const userHome = makeAbsolutePath(path, selection.userHome);
    const projectRoot =
      selection.scope === "project" && selection.projectRoot !== undefined
        ? makeAbsolutePath(path, selection.projectRoot)
        : location.projectRoot;
    const selected =
      projectRoot === location.projectRoot && userHome === location.userHome
        ? location
        : {
            ...location,
            projectRoot,
            userHome,
            nativeDirectoryInputs: { ...location.nativeDirectoryInputs, userHome },
          };
    const documentRootMatches =
      selection.scope === "project"
        ? projectRoot === location.projectRoot
        : userHome === location.userHome;
    return { selected, documents: documentRootMatches ? location : selected };
  });

/** Optional persisted documents, including their separate read and decode failures. */
export const workspaceScopeState = (selection: WorkspaceScopeSelection) =>
  Effect.flatMap(scopePaths(selection), ({ documents }) =>
    stateLoadersFor(documents, selection.scope),
  );

/** The scoped inventory and raw document view for rules on the selected input. */
export const workspaceScopeModel = (selection: WorkspaceScopeSelection) =>
  Effect.gen(function* () {
    const { selected, documents } = yield* scopePaths(selection);
    const phase = yield* workspaceReadPhaseFor(selected);
    return yield* phase !== undefined && selection.scope === selected.scope
      ? phase.readModel
      : readModelFor(selected, selection.scope, yield* stateLoadersFor(documents, selection.scope));
  });

const requireInitializedWorkspace = <R>(
  settingsPath: string,
  settings: Effect.Effect<Option.Option<Settings>, WorkspaceSettingsReadFailure, R>,
  lockfile: Effect.Effect<Lockfile, WorkspaceLockfileReadFailure, R>,
) =>
  settings.pipe(
    Effect.flatMap(
      Option.match({
        onNone: () =>
          lockfile.pipe(
            Effect.matchEffect({
              onFailure: (
                error,
              ): Effect.Effect<never, LockfileVersionUnsupported | WorkspaceNotInitialized> =>
                error instanceof LockfileVersionUnsupported
                  ? Effect.fail(error)
                  : Effect.fail(new WorkspaceNotInitialized({ settingsPath })),
              onSuccess: (): Effect.Effect<
                never,
                LockfileVersionUnsupported | WorkspaceNotInitialized
              > => Effect.fail(new WorkspaceNotInitialized({ settingsPath })),
            }),
          ),
        onSome: () => Effect.void,
      }),
    ),
  );

/** Capture documented native selection inputs once for a workspace or setup candidate. */
export const captureNativeDirectoryInputs = (userHome: string) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const claudeSkills = yield* envOption("AXM_CLAUDE_SKILLS_DIR");
    const geminiSkills = yield* envOption("AXM_GEMINI_CLI_SKILLS_DIR");
    const xdgConfig = yield* envOption("XDG_CONFIG_HOME");
    const grokHome = yield* envOption("GROK_HOME");
    const codexHome = yield* envOption("CODEX_HOME");
    const claudeConfig = yield* envOption("CLAUDE_CONFIG_DIR");
    const copilotHome = yield* envOption("COPILOT_HOME");
    const piHome = yield* envOption("PI_CODING_AGENT_DIR");
    const vscodeMcp = yield* envOption("AXM_VSCODE_USER_MCP_CONFIG");
    return {
      userHome,
      selectedFiles: Option.isSome(vscodeMcp) ? { "vscode-user-mcp": vscodeMcp.value } : {},
      userConfigRootOverrides: {
        ...(Option.isSome(copilotHome) ? { "github-copilot-cli": copilotHome.value } : {}),
        ...(Option.isSome(piHome) ? { pi: piHome.value } : {}),
        // Grok resolves a relative GROK_HOME at launch, independently of the user home.
        ...(Option.isSome(grokHome) && grokHome.value !== ""
          ? { "grok-cli": path.resolve(grokHome.value) }
          : {}),
        ...(Option.isSome(codexHome) ? { codex: codexHome.value } : {}),
        ...(Option.isSome(claudeConfig) ? { "claude-code": claudeConfig.value } : {}),
      },
      skillsDirectoryOverrides: {
        ...(Option.isSome(claudeSkills) ? { "claude-code": claudeSkills.value } : {}),
        ...(Option.isSome(geminiSkills) ? { "gemini-cli": geminiSkills.value } : {}),
      },
      xdgConfigRoot: Option.isSome(xdgConfig)
        ? path.resolve(userHome, xdgConfig.value)
        : path.join(userHome, ".config"),
    };
  });

// Before GROK_HOME support, AXM always projected to ~/.grok. Preserve each existing
// destination independently. The lock records subagent paths. Skills link to acquired content.
const existingGrokDirectories = (home: string, acquiredRoot: string, lock: Lockfile) =>
  Effect.gen(function* () {
    const retained: Array<"skill" | "subagent"> = [];
    if (
      Object.keys(lock.projections?.subagents?.units ?? {}).some((unit) =>
        unit.startsWith(".grok/agents/"),
      )
    )
      retained.push("subagent");
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = path.join(home, ".grok", "skills");
    const entries = yield* fs
      .readDirectoryEntries(directory)
      .pipe(Effect.catchIf(isNotFound, () => Effect.succeed([])));
    for (const entry of entries) {
      if (entry.type !== "SymbolicLink") continue;
      const target = yield* fs.readLink(path.join(directory, entry.name));
      if (
        isLexicallyWithin(path, acquiredRoot, path.resolve(directory, target), {
          includeSelf: false,
        })
      ) {
        retained.push("skill");
        break;
      }
    }
    return retained;
  }).pipe(
    Effect.mapError(
      (cause) =>
        new WorkspaceLayoutError({
          detail: "Cannot check existing Grok Build CLI skill destinations",
          cause,
        }),
    ),
  );

const defaultBuiltInSources: ReadonlyArray<SourceHostConfig> = [];

/** Physical identity used for settings provenance and workspace authorities. */
export const resolveWorkspaceRoot = (root: AbsolutePath) =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    if ((yield* selectedExecutionDirectory)?.root === root) return root;
    const referent = yield* resolveNativeReferent(root).pipe(
      Effect.mapError(
        (cause) =>
          new WorkspaceLayoutError({
            detail: "Cannot resolve the selected workspace's physical location",
            cause,
          }),
      ),
    );
    return makeAbsolutePath(path, referent);
  });

/** Resolve and validate an initialized workspace, or an explicitly permitted first-use location. */
export const makeWorkspaceLocation = (
  options: WorkspaceStateOptions,
): Effect.Effect<
  WorkspaceLocationService,
  WorkspaceStateError,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const configuredUserHome = yield* resolveUserHome();
    const projectRoot =
      options.scope === "project"
        ? yield* resolveWorkspaceRoot(options.projectRoot)
        : options.projectRoot;
    const userHome =
      options.scope === "user"
        ? yield* resolveWorkspaceRoot(configuredUserHome)
        : configuredUserHome;
    const nativeDirectoryInputs = yield* captureNativeDirectoryInputs(userHome);
    const initialUserLayout = yield* resolveUserWorkspaceLayout(userHome);
    const userRuntimeDir = initialUserLayout.runtimeDir;
    const projectRuntimeDir = yield* getProjectRuntimeDir(projectRoot);
    const runtimeDir = options.scope === "user" ? userRuntimeDir : projectRuntimeDir;
    const initialProjectState = resolveProjectWorkspaceStatePaths(path, projectRoot);
    const settingsPath =
      options.scope === "user" ? initialUserLayout.settingsPath : initialProjectState.settingsPath;
    const lockPath =
      options.scope === "user" ? initialUserLayout.lockPath : initialProjectState.lockPath;
    const baseDir: AbsolutePath = options.scope === "user" ? userHome : projectRoot;
    const cells: StateCellPaths = {
      ...(options.initialSettings === undefined
        ? {}
        : { initialSettings: options.initialSettings }),
      ...(options.observationView?.kind !== "git-index"
        ? {}
        : { observationView: options.observationView }),
      scope: options.scope,
      nativeDirectoryInputs,
      projectRoot,
      userHome,
      projectRuntimeDir,
      userRuntimeDir,
    };

    // Construction-owned loaders, keyed by logical scope: project and user
    // documents stay distinct even when both runtime directories coincide.
    const fs = yield* FileSystem.FileSystem;
    const versions = yield* ReadableFileVersions;
    const matchingVersions = versions?.fileSystem === fs ? versions : undefined;
    const initial =
      options.observationView?.kind !== "git-index"
        ? makeInitializedDocuments(
            fs,
            path,
            matchingVersions?.version ?? (() => Effect.succeed(undefined)),
            matchingVersions?.directoryVersion,
            matchingVersions?.versionOrMissing,
          )
        : undefined;
    const construct = (scope: WorkspaceScope, paths: { settingsPath: string; lockPath: string }) =>
      freshStateLoadersFor(cells, scope, initial?.documents.grammarFor(scope)).pipe(
        Effect.flatMap(
          (source) =>
            initial?.capture(scope, paths.settingsPath, paths.lockPath, source) ??
            Effect.succeed(source),
        ),
      );
    const projectLoaders = yield* Effect.cached(construct("project", initialProjectState));
    const userLoaders = yield* Effect.cached(construct("user", initialUserLayout));
    const loadersFor = (scope: WorkspaceScope) =>
      scope === "project" ? projectLoaders : userLoaders;

    if (options.initialSettings !== undefined) {
      // First install may supply missing settings, never replace malformed or newer state.
      yield* readLockfileCell(cells, runtimeDir, undefined, loadersFor);
    }
    if (options.allowUninitialized !== true) {
      yield* requireInitializedWorkspace(
        settingsPath,
        readSettingsCell(cells, runtimeDir, undefined, loadersFor),
        readLockfileCell(cells, runtimeDir, undefined, loadersFor),
      );
      yield* readLockfileCell(cells, runtimeDir, undefined, loadersFor);
    }

    const projectSettings = yield* readSettingsCell(
      cells,
      projectRuntimeDir,
      "project",
      loadersFor,
    ).pipe(Effect.map(Option.getOrElse(() => createDefaultSettings())));
    const userSettings = yield* readSettingsCell(cells, userRuntimeDir, "user", loadersFor).pipe(
      Effect.map(Option.getOrElse(() => createDefaultSettings())),
    );
    // Both settings documents participate in configuration validity. Only a selected
    // project owns the physical authored-root checks for its workspace layout.
    const selectedLayout =
      options.scope === "project"
        ? yield* resolveProjectWorkspaceLayout(
            projectRoot,
            projectSettings,
            initial ? yield* initial.selectAuthoredDirectories(projectRoot) : undefined,
          )
        : yield* resolveAuthoredDirectories(path, projectRoot, projectSettings).pipe(
            Effect.andThen(resolveUserWorkspaceLayout(userHome, userSettings)),
          );
    const layout = yield* Ref.make<WorkspaceLayout>(selectedLayout);
    const grokHome = nativeDirectoryInputs.userConfigRootOverrides["grok-cli"];
    const retained =
      options.scope === "user" &&
      userSettings.agents?.includes("grok-cli") &&
      grokHome !== undefined &&
      grokHome !== path.join(userHome, ".grok")
        ? yield* existingGrokDirectories(
            userHome,
            selectedLayout.acquiredRoot,
            yield* readLockfileCell(cells, userRuntimeDir, "user", loadersFor),
          )
        : [];

    return {
      ...cells,
      ...(initial !== undefined
        ? {
            ...(options.initialSettings === undefined
              ? { [initializedSettings]: initial.settings }
              : {}),
            [initializedDocuments]: initial.documents,
          }
        : {}),
      ...(retained.length === 0
        ? {}
        : {
            nativeDirectoryInputs: {
              ...nativeDirectoryInputs,
              retainedUserDirectories: { "grok-cli": retained },
            },
          }),
      baseDir,
      runtimeDir,
      settingsPath,
      lockPath,
      layout,
      builtInSources: options.builtInSources ?? defaultBuiltInSources,
    };
  }).pipe(Effect.withSpan("Workspace.selectLocation"));
