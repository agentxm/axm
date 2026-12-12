import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Option from "effect/Option";
import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";
import { WorkspaceLayoutError } from "./errors.js";
import {
  extensionTypes,
  extensionTypeToPlural,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions/common";
import { ACQUIRED_EXTENSIONS_DIR, LOCK_FILENAME, USER_WORKSPACE_DIRECTORY } from "./constants.js";
import { AXM_DIR_NAME, isLexicallyWithin, isNotFound } from "@agentxm/host-primitives";
import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import type { Settings } from "../desired/settings/schema.js";
import { makeAbsolutePath, type AbsolutePath } from "@agentxm/extension-model/unstable/path-types";
import { SETTINGS_FILENAME } from "@agentxm/extension-model/unstable/workspace-files";

const RUNTIME_DIRECTORY = AXM_DIR_NAME;

/** Each type's authored root before settings override it: the type's plural segment. */
export const DEFAULT_AUTHORED_DIRECTORIES = extensionTypeToPlural;

export interface ProjectWorkspaceLayout {
  readonly scope: "project";
  readonly workspaceRoot: AbsolutePath;
  readonly projectRoot: AbsolutePath;
  readonly settingsPath: AbsolutePath;
  readonly lockPath: AbsolutePath;
  readonly runtimeDir: AbsolutePath;
  readonly acquiredRoot: AbsolutePath;
  readonly owner?: Handle;
  readonly authoredRoot: (type: ExtensionType) => AbsolutePath;
}

export interface UserWorkspaceLayout {
  readonly scope: "user";
  readonly userHome: AbsolutePath;
  readonly axmHome: AbsolutePath;
  readonly workspaceRoot: AbsolutePath;
  readonly settingsPath: AbsolutePath;
  readonly lockPath: AbsolutePath;
  readonly runtimeDir: AbsolutePath;
  readonly acquiredRoot: AbsolutePath;
  readonly owner?: Handle;
}

export type WorkspaceLayout = ProjectWorkspaceLayout | UserWorkspaceLayout;

/**
 * The same layout with `owner` established.
 *
 * A layout is resolved once from settings, so a command that records an owner
 * must replace it for the owner to be visible to the resolution that follows
 * in the same run.
 */
export const withLayoutOwner = (layout: WorkspaceLayout, owner: Handle): WorkspaceLayout =>
  layout.scope === "project" ? { ...layout, owner } : { ...layout, owner };

export const resolveProjectWorkspaceStatePaths = (path: Path.Path, projectRoot: AbsolutePath) => ({
  settingsPath: makeAbsolutePath(path, path.join(projectRoot, SETTINGS_FILENAME)),
  lockPath: makeAbsolutePath(path, path.join(projectRoot, LOCK_FILENAME)),
  runtimeDir: makeAbsolutePath(path, path.join(projectRoot, RUNTIME_DIRECTORY)),
  acquiredRoot: makeAbsolutePath(path, path.join(projectRoot, ACQUIRED_EXTENSIONS_DIR)),
});

export const configuredAuthoredDirectory = (settings: Settings, type: ExtensionType): string => {
  switch (type) {
    case "skill":
      return settings.skillsConfig?.dir ?? DEFAULT_AUTHORED_DIRECTORIES.skill;
    case "mcp-server":
      return settings.mcpServersConfig?.dir ?? DEFAULT_AUTHORED_DIRECTORIES["mcp-server"];
    case "subagent":
      return settings.subagentsConfig?.dir ?? DEFAULT_AUTHORED_DIRECTORIES.subagent;
    case "rule":
      return settings.rulesConfig?.dir ?? DEFAULT_AUTHORED_DIRECTORIES.rule;
    case "hook":
      return settings.hooksConfig?.dir ?? DEFAULT_AUTHORED_DIRECTORIES.hook;
    case "knowledge":
      return settings.knowledgeConfig?.dir ?? DEFAULT_AUTHORED_DIRECTORIES.knowledge;
    case "pack":
      return settings.packsConfig?.dir ?? DEFAULT_AUTHORED_DIRECTORIES.pack;
  }
};

const layoutError = (detail: string, cause?: unknown): WorkspaceLayoutError =>
  new WorkspaceLayoutError({ detail, ...(cause === undefined ? {} : { cause }) });

const validateLexicalDirectory = (
  path: Path.Path,
  projectRoot: AbsolutePath,
  type: ExtensionType,
  configured: string,
  reservedRoots: ReadonlyArray<string>,
): Effect.Effect<AbsolutePath, WorkspaceLayoutError> => {
  if (
    path.isAbsolute(configured) ||
    configured === "." ||
    path.normalize(configured) !== configured ||
    configured.split(/[\\/]/u).some((segment) => segment === ".." || segment === ".")
  ) {
    return Effect.fail(
      layoutError(
        `Invalid ${type} authored directory "${configured}": expected a normalized workspace-relative path`,
      ),
    );
  }

  const resolved = path.resolve(projectRoot, configured);
  if (!isLexicallyWithin(path, projectRoot, resolved)) {
    return Effect.fail(
      layoutError(`Invalid ${type} authored directory "${configured}": path escapes the workspace`),
    );
  }
  const collision = reservedRoots.find((reserved) => isLexicallyWithin(path, reserved, resolved));
  if (collision !== undefined) {
    return Effect.fail(
      layoutError(
        `Invalid ${type} authored directory "${configured}": overlaps reserved path ${collision}`,
      ),
    );
  }
  return Effect.succeed(makeAbsolutePath(path, resolved));
};

const validateExistingAuthoredRoot = (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  realProjectRootOf: Effect.Effect<string>,
  type: ExtensionType,
  root: AbsolutePath,
  readDirectory: FileSystem.FileSystem["readDirectory"],
  rootEntry: FileSystem.FileSystem["lstat"],
): Effect.Effect<void, WorkspaceLayoutError> =>
  Effect.gen(function* () {
    const entry = yield* rootEntry(root).pipe(
      Effect.map(Option.some),
      Effect.catchIf(isNotFound, () => Effect.succeedNone),
      Effect.mapError((cause) =>
        layoutError(`Failed to inspect ${type} authored root ${root}`, cause),
      ),
    );
    if (Option.isNone(entry)) return;
    const info = entry.value;
    if (info.type === "SymbolicLink") {
      // The previous existence probe treated a dangling configured root as absent.
      const present = yield* fs
        .exists(root)
        .pipe(
          Effect.mapError((cause) =>
            layoutError(`Failed to inspect ${type} authored root ${root}`, cause),
          ),
        );
      if (!present) return;
      return yield* layoutError(
        `Invalid ${type} authored root ${root}: authored roots cannot be symlinks`,
      );
    }
    if (info.type !== "Directory") {
      return yield* layoutError(`Invalid ${type} authored root ${root}: expected a directory`);
    }

    const realProjectRoot = yield* realProjectRootOf;
    const realRoot = yield* fs
      .realPath(root)
      .pipe(
        Effect.mapError((cause) =>
          layoutError(`Failed to resolve ${type} authored root ${root}`, cause),
        ),
      );
    if (!isLexicallyWithin(path, realProjectRoot, realRoot)) {
      return yield* layoutError(
        `Invalid ${type} authored root ${root}: real path escapes the workspace`,
      );
    }

    const children = yield* readDirectory(root).pipe(
      Effect.mapError((cause) =>
        layoutError(`Failed to inspect ${type} authored root ${root}`, cause),
      ),
    );
    for (const child of children) {
      const childPath = path.join(root, child);
      const childInfo = yield* fs
        .lstat(childPath)
        .pipe(
          Effect.mapError((cause) =>
            layoutError(`Failed to inspect ${type} authored package ${childPath}`, cause),
          ),
        );
      if (childInfo.type === "SymbolicLink") {
        return yield* layoutError(
          `Invalid ${type} authored package ${childPath}: direct package directories cannot be symlinks`,
        );
      }
    }
  });

/**
 * Where a project keeps the packages it authors, one root per extension type.
 * Each configured directory is a normalized path inside the project, and no
 * root may overlap another, the install root, runtime state, or an agent's
 * projection root. This reads no files, so it holds for a project AXM is only
 * looking at as well as for the one it is managing.
 */
export const resolveAuthoredDirectories = (
  path: Path.Path,
  projectRoot: AbsolutePath,
  configured: (type: ExtensionType) => string,
): Effect.Effect<ReadonlyMap<ExtensionType, AbsolutePath>, WorkspaceLayoutError> =>
  Effect.gen(function* () {
    const { runtimeDir, acquiredRoot } = resolveProjectWorkspaceStatePaths(path, projectRoot);
    const agentRoots = Object.values(AGENT_DESCRIPTORS).flatMap((agent) =>
      agent.rootDir === undefined ? [] : [path.join(projectRoot, agent.rootDir)],
    );
    const reservedRoots = [runtimeDir, acquiredRoot, ...agentRoots];
    const roots = new Map<ExtensionType, AbsolutePath>();

    for (const extensionType of extensionTypes) {
      const root = yield* validateLexicalDirectory(
        path,
        projectRoot,
        extensionType,
        configured(extensionType),
        reservedRoots,
      );
      for (const [otherType, otherRoot] of roots) {
        if (isLexicallyWithin(path, otherRoot, root) || isLexicallyWithin(path, root, otherRoot)) {
          return yield* layoutError(
            `Invalid ${extensionType} authored directory ${root}: overlaps ${otherType} authored root ${otherRoot}`,
          );
        }
      }
      roots.set(extensionType, root);
    }
    return roots;
  });

/**
 * Resolve authored directories under an absolute project root. Invalid layouts fail with
 * WorkspaceLayoutError.
 */
export const resolveProjectWorkspaceLayout = (
  projectRoot: AbsolutePath,
  settings: Settings,
  inspection?: {
    readonly readDirectory?: FileSystem.FileSystem["readDirectory"];
    readonly entry?: FileSystem.FileSystem["lstat"];
    readonly confirmed?: (root: string) => Effect.Effect<boolean>;
  },
): Effect.Effect<ProjectWorkspaceLayout, WorkspaceLayoutError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const statePaths = resolveProjectWorkspaceStatePaths(path, projectRoot);
    const { runtimeDir, acquiredRoot } = statePaths;
    const roots = yield* resolveAuthoredDirectories(path, projectRoot, (type) =>
      configuredAuthoredDirectory(settings, type),
    );
    // Every existing root of this call compares against one project real path,
    // resolved at the first root that needs it; each root's own real path stays fresh.
    const realProjectRoot = yield* Effect.cached(
      fs.realPath(projectRoot).pipe(Effect.orElseSucceed(() => path.resolve(projectRoot))),
    );
    for (const [extensionType, root] of roots) {
      if (inspection?.confirmed && (yield* inspection.confirmed(root))) continue;
      yield* validateExistingAuthoredRoot(
        fs,
        path,
        realProjectRoot,
        extensionType,
        root,
        inspection?.readDirectory ?? fs.readDirectory,
        inspection?.entry ?? fs.lstat,
      ).pipe(Effect.withSpan("Workspace.validateAuthoredRoot"));
    }

    const authoredRoot = (type: ExtensionType): AbsolutePath => {
      const root = roots.get(type);
      if (root !== undefined) return root;
      return makeAbsolutePath(path, path.join(projectRoot, DEFAULT_AUTHORED_DIRECTORIES[type]));
    };

    return {
      scope: "project",
      workspaceRoot: projectRoot,
      projectRoot,
      settingsPath: statePaths.settingsPath,
      lockPath: statePaths.lockPath,
      runtimeDir,
      acquiredRoot,
      ...(settings.owner === undefined ? {} : { owner: settings.owner }),
      authoredRoot,
    };
  });

/** Derive the user workspace and acquired package directories from an absolute home directory. */
export const resolveUserWorkspaceLayout = (
  userHome: AbsolutePath,
  settings: Settings = {},
): Effect.Effect<UserWorkspaceLayout, never, Path.Path> =>
  Effect.gen(function* () {
    const path = yield* Path.Path;
    const axmHome = makeAbsolutePath(path, path.join(userHome, AXM_DIR_NAME));
    const workspaceRoot = makeAbsolutePath(path, path.join(axmHome, USER_WORKSPACE_DIRECTORY));
    return {
      scope: "user",
      userHome,
      axmHome,
      workspaceRoot,
      settingsPath: makeAbsolutePath(path, path.join(workspaceRoot, SETTINGS_FILENAME)),
      lockPath: makeAbsolutePath(path, path.join(workspaceRoot, LOCK_FILENAME)),
      runtimeDir: makeAbsolutePath(path, path.join(workspaceRoot, RUNTIME_DIRECTORY)),
      acquiredRoot: makeAbsolutePath(path, path.join(workspaceRoot, ACQUIRED_EXTENSIONS_DIR)),
      ...(settings.owner === undefined ? {} : { owner: settings.owner }),
    };
  });
