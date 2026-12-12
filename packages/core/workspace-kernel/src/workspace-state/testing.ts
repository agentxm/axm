import { WorkspaceStateLive, layer as workspaceLayer, type WorkspaceStateOptions } from "./live.js";
import { RegistryClientFactoryTest, OfflineHttpClient } from "@agentxm/registry-client/testing";
import type { NativeEntryRemoval } from "../locations/index.js";
/**
 * @agentxm/workspace-kernel/workspace-state deterministic test layers and fixtures.
 *
 * In-memory and fixture-backed implementations of this package's own
 * services for tests and executable specifications. Production source never
 * imports this module.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as fs from "node:fs";
export { makeWorkspaceLocation } from "./workspace/location.js";
import * as nodePath from "node:path";

import * as ByteSize from "effect/ByteSize";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";

import {
  decodeExtensionNameSync,
  type ExtensionName,
} from "@agentxm/extension-model/unstable/extensions";
import { decodeHandleSync, type Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import {
  decodeVersionSync,
  type Version,
} from "@agentxm/extension-model/unstable/version-constraints";
import { SETTINGS_FILENAME } from "@agentxm/extension-model/unstable/workspace-files";
import { WorkspaceTransactionScope, type WorkspaceTransitionLock } from "../settlement/index.js";
import { WorkspaceTransactionScopeTest } from "../settlement/testing.js";
import { ConfiguredAgentOutcomesProvider } from "./workspace/configured-agent-outcomes-provider.js";
import { LOCK_FILENAME } from "./workspace/constants.js";
import {
  computeMaterializedTreeIntegrity,
  type MaterializedTreeInvalid,
  type TreeIntegrity,
} from "./workspace/materialized-tree.js";

export {
  desiredConstraintOf,
  configuredRow,
  type WorkspaceReadTestFacts,
  WorkspaceReadTest,
  TEST_TREE_INTEGRITY,
  makeRegistrySkillLockEntry,
  makeRegistryMcpServerLockEntry,
  makeRegistryPackLockEntry,
  AcceptedResolutionWriterTest,
  ProjectionRowsTest,
} from "./workspace/test-stubs.js";
export {
  SHARED_MEMBER,
  SHARED_MEMBER_PACKS,
  SHARED_MEMBER_PIN,
  DISABLED_MCP,
  sharedMemberBody,
  publishSharedMemberScenario,
  sharedMemberSettings,
  sharedMemberOutsidePinFact,
  SHARED_SUBAGENT,
  SHARED_SUBAGENT_PACKS,
  publishSharedSubagentScenario,
  sharedSubagentSettings,
  sharedMemberGraph,
} from "./workspace/test-scenarios.js";

/** Decode a fixture handle. Invalid literals throw. */
export const handle = (value: string): Handle => decodeHandleSync(value);

/** Decode a fixture extension name. Invalid literals throw. */
export const extensionName = (value: string): ExtensionName => decodeExtensionNameSync(value);

/** Decode an exact fixture version. Ranges and invalid versions throw. */
export const exactVersion = (value: string): Version => decodeVersionSync(value);

/**
 * The sentence a failure reads with in a test's structural rendering: its
 * detail, subject, or message, or that of the failure it wraps.
 */
export const describeTestFailure = (failure: unknown): string => {
  if (typeof failure === "object" && failure !== null) {
    for (const key of ["detail", "subject", "message"] as const) {
      if (key in failure) {
        const candidate = Reflect.get(failure, key);
        if (typeof candidate === "string" && candidate.length > 0) return candidate;
      }
    }
    if ("cause" in failure && failure.cause !== undefined && failure.cause !== failure) {
      return describeTestFailure(failure.cause);
    }
  }
  return String(failure);
};

/** Give fixture-owned Registry sources an explicit default without changing production policy. */
export const withTestRegistryDefault = <Settings extends Readonly<object>>(
  settings: Settings,
): Settings | (Settings & { readonly defaultRegistry: "test" }) => {
  const sources = "sources" in settings ? settings.sources : undefined;
  const hasTestRegistry =
    Array.isArray(sources) &&
    sources.some(
      (source) =>
        typeof source === "object" && source !== null && "name" in source && source.name === "test",
    );
  const defaultRegistry = "defaultRegistry" in settings ? settings.defaultRegistry : undefined;
  return hasTestRegistry && defaultRegistry === undefined
    ? { defaultRegistry: "test", ...settings }
    : settings;
};

/**
 * Snapshot fixture bytes, including empty directories and links. Returns an
 * empty record for an absent root. Reading an inaccessible entry throws.
 */
export const snapshotTree = (root: string): Readonly<Record<string, string>> => {
  if (!fs.existsSync(root)) return {};
  const entries: Array<readonly [string, string]> = [];
  const walk = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolute = nodePath.join(directory, entry.name);
      const relative = nodePath.relative(root, absolute);
      if (entry.isSymbolicLink()) {
        entries.push([relative, `symlink:${fs.readlinkSync(absolute)}`]);
      } else if (entry.isDirectory()) {
        entries.push([relative, "directory"]);
        walk(absolute);
      } else {
        entries.push([relative, `file:${fs.readFileSync(absolute).toString("base64")}`]);
      }
    }
  };
  walk(root);
  return Object.fromEntries(entries.sort(([left], [right]) => left.localeCompare(right, "en")));
};

/** Snapshot one fixture path. Absence returns an empty record. Other filesystem errors throw. */
export const snapshotPath = (absolute: string): Readonly<Record<string, string>> => {
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(absolute);
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
      return {};
    }
    throw error;
  }
  if (stat.isSymbolicLink()) return { ".": `symlink:${fs.readlinkSync(absolute)}` };
  if (stat.isDirectory()) return snapshotTree(absolute);
  return { ".": `file:${fs.readFileSync(absolute).toString("base64")}` };
};

const fileErrorTag = (cause: unknown): PlatformError.SystemErrorTag => {
  const code =
    typeof cause === "object" && cause !== null && "code" in cause ? cause.code : undefined;
  if (code === "ENOENT") return "NotFound";
  if (code === "EEXIST") return "AlreadyExists";
  if (code === "EACCES" || code === "EPERM") return "PermissionDenied";
  return "Unknown";
};

const syncFileCall = <A>(method: string, target: string, run: () => A) =>
  Effect.try({
    try: run,
    catch: (cause) =>
      PlatformError.systemError({
        _tag: fileErrorTag(cause),
        module: "FileSystem",
        method,
        pathOrDescriptor: target,
        cause,
      }),
  });

const fileType = (entry: fs.BigIntStats | fs.Dirent): FileSystem.File.Type =>
  entry.isSymbolicLink()
    ? "SymbolicLink"
    : entry.isDirectory()
      ? "Directory"
      : entry.isFile()
        ? "File"
        : entry.isBlockDevice()
          ? "BlockDevice"
          : entry.isCharacterDevice()
            ? "CharacterDevice"
            : entry.isFIFO()
              ? "FIFO"
              : entry.isSocket()
                ? "Socket"
                : "Unknown";

const fileInfo = (target: string, followLinks = true): FileSystem.File.Info => {
  const stat = followLinks
    ? fs.statSync(target, { bigint: true })
    : fs.lstatSync(target, { bigint: true });
  return {
    type: fileType(stat),
    mtime: Option.some(stat.mtime),
    atime: Option.some(stat.atime),
    birthtime: Option.some(stat.birthtime),
    dev: BigInt(stat.dev),
    ino: Option.some(BigInt(stat.ino)),
    mode: Number(stat.mode),
    nlink: Option.some(BigInt(stat.nlink)),
    uid: Option.some(Number(stat.uid)),
    gid: Option.some(Number(stat.gid)),
    rdev: Option.some(BigInt(stat.rdev)),
    size: ByteSize.bytes(stat.size),
    blksize: Option.some(ByteSize.bytes(stat.blksize)),
    blocks: Option.some(BigInt(stat.blocks)),
  };
};

/** Synchronous native reads for production integrity checks in fixture setup. */
export const SyncNodeFileSystem: Layer.Layer<FileSystem.FileSystem> = Layer.succeed(
  FileSystem.FileSystem,
  FileSystem.make({
    ...FileSystem.makeNoop({}),
    readDirectory: (target) => syncFileCall("readDirectory", target, () => fs.readdirSync(target)),
    readDirectoryEntries: (target) =>
      syncFileCall("readDirectoryEntries", target, () =>
        fs
          .readdirSync(target, { withFileTypes: true })
          .map((entry) => ({ name: entry.name, type: fileType(entry) })),
      ),
    stat: (target) => syncFileCall("stat", target, () => fileInfo(target)),
    lstat: (target) => syncFileCall("lstat", target, () => fileInfo(target, false)),
    readLink: (target) => syncFileCall("readLink", target, () => fs.readlinkSync(target)),
    readFile: (target) => syncFileCall("readFile", target, () => fs.readFileSync(target)),
  }),
);

/** Hash a fixture package with the production materialized-tree contract. */
export const treeIntegrityOf = (
  root: string,
): Effect.Effect<TreeIntegrity, MaterializedTreeInvalid> =>
  computeMaterializedTreeIntegrity(root).pipe(
    Effect.provide(Layer.merge(SyncNodeFileSystem, Path.layer)),
  );

/** Hash a fixture synchronously. Unreadable or invalid trees throw during setup. */
export const treeIntegrityOfSync = (root: string): TreeIntegrity =>
  // eslint-disable-next-line no-restricted-syntax -- fixture setup outside any Effect: tests record a package's integrity while writing its lock entry
  Effect.runSync(treeIntegrityOf(root));

/**
 * A transaction scope over an explicit workspace runtime directory. It places
 * the two authoritative files where the project layout places them and takes
 * its admission from an in-memory transition-lock world, so a test that runs
 * a workspace transaction creates no lock file and waits on Effect time.
 */
export const MockWorkspaceTransactionScope = (
  axmDir = "/tmp/axm",
  options?: { readonly lock?: WorkspaceTransitionLock },
): Layer.Layer<
  WorkspaceTransactionScope,
  never,
  FileSystem.FileSystem | Path.Path | NativeEntryRemoval
> =>
  WorkspaceTransactionScopeTest(
    {
      workspaceDir: axmDir,
      settingsPath: nodePath.join(axmDir, SETTINGS_FILENAME),
      lockPath: nodePath.join(axmDir, LOCK_FILENAME),
    },
    options,
  );

/** A provider with no per-type refinement: every outcome stays generic. */
export const ConfiguredAgentOutcomesProviderTest: Layer.Layer<ConfiguredAgentOutcomesProvider> =
  Layer.succeed(ConfiguredAgentOutcomesProvider, { byExtensionType: {} });
export { projectionDigestFixture, packIdentityFixture } from "./hash-fixtures.js";
export { WorkspaceReadModelTest } from "./observed/__fixtures__/test-layer.js";
export { makeWorkspaceReadModel } from "./observed/service.js";
export {
  type ScopeFiles,
  type FixtureSpec,
  buildFixture,
} from "./observed/__fixtures__/builder.js";
export { storedLockfileFixture } from "./observed/__fixtures__/decoders.js";

/** Native workspace services with an offline Registry transport for local-state fixtures. */
export const WorkspaceStateTest = (options: WorkspaceStateOptions) =>
  WorkspaceStateLive(options).pipe(Layer.provide(RegistryClientFactoryTest(OfflineHttpClient)));

/** Native workspace and transaction services with the same offline Registry fixture. */
export const WorkspaceLayerTest = (options: WorkspaceStateOptions) =>
  workspaceLayer(options).pipe(Layer.provide(RegistryClientFactoryTest(OfflineHttpClient)));

export { CurrentWorkspaceReadPhase } from "./workspace/read-phase.js";
/** Test access to the actual precedence implementation for independent merge counts. */
export * as registrySelection from "./workspace/registry-selection.js";
