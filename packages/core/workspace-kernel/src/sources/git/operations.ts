import { annotateWork, withWork } from "@agentxm/host-primitives/work-observation";
/**
 * Git operations for cloning repositories at specific refs.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import {
  redactCredentialText,
  OperationRequestBudget,
  NetworkDisabled,
} from "@agentxm/host-primitives";
import { createHash } from "node:crypto";
import * as FileSystem from "effect/FileSystem";
import * as Array from "effect/Array";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { GitObjectIdSchema } from "@agentxm/extension-model/unstable/sources/types";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import type * as PlatformError from "effect/PlatformError";
import { simpleGit, type SimpleGit, type SimpleGitOptions } from "simple-git";

import { GitOperationFailed, type GitOperation } from "../errors.js";
import { observeGitRemoteRefs, type GitRemoteRefs } from "../shared-acquisitions.js";
import { makeWorkspaceObservation } from "../../operations/index.js";
import {
  selectedGitTransportFingerprint,
  inheritedGitEnvironment,
} from "../../acquisition/index.js";

// -----------------------------------------------------------------------------
// Internal Helpers
// -----------------------------------------------------------------------------

const withGitRequestPermit = <A, E, R>(url: string, effect: Effect.Effect<A, E, R>) =>
  Effect.serviceOption(OperationRequestBudget).pipe(
    Effect.flatMap((budget) =>
      Option.isNone(budget) ? effect : budget.value.withAttempt(gitRequestOrigin(url), effect),
    ),
  );

const gitRequestOrigin = (url: string): string => {
  try {
    const parsed = new URL(url);
    return parsed.host.length === 0
      ? url
      : parsed.origin === "null"
        ? `${parsed.protocol}//${parsed.host}`
        : parsed.origin;
  } catch {
    const host = /^(?:[^@]+@)?([^:]+):/u.exec(url)?.[1];
    return host === undefined ? url : `ssh://${host}`;
  }
};

const INTERACTIVE_COMMAND_VARIABLES: ReadonlySet<string> = new Set([
  "editor",
  "visual",
  "git_editor",
  "git_sequence_editor",
  "pager",
  "git_pager",
]);

const createGit = (baseDir: string, abort?: AbortSignal): SimpleGit => {
  // Git never opens an editor or pager here, and simple-git rejects inherited
  // editor and pager commands. Remove them under the same trimmed,
  // case-insensitive key match simple-git applies. Repository selectors have
  // already been removed by the inherited transport adapter.
  const environment = {
    ...Object.fromEntries(
      Object.entries(inheritedGitEnvironment()).filter(
        ([key]) => !INTERACTIVE_COMMAND_VARIABLES.has(key.trim().toLowerCase()),
      ),
    ),
    GIT_TERMINAL_PROMPT: "0",
    GIT_LFS_SKIP_SMUDGE: "1",
  };
  const options: Partial<SimpleGitOptions> = {
    baseDir,
    binary: "git",
    maxConcurrentProcesses: 1,
    // Preserve this process's explicit transport context under the v4 environment
    // guard. Unsafe-operation checks still validate the forwarded settings.
    allowEnvironment: Object.keys(environment),
    unsafe: { allowUnsafeSshCommand: true },
    ...(abort === undefined ? {} : { abort }),
  };

  return simpleGit(options).env(environment);
};

const foreignReason = (error: unknown): string | undefined => {
  const message =
    typeof error === "string" ? error : error instanceof Error ? error.message : undefined;
  const reason = message?.trim();
  return reason === undefined || reason.length === 0 ? undefined : reason;
};

/**
 * Maps unknown errors to the typed git failure with appropriate context. The
 * detail carries the foreign reason when there is one, with credential shapes
 * such as URL userinfo redacted; the original error stays in `cause`.
 */
const mapGitError =
  (operation: GitOperation, context?: string) =>
  (error: unknown): GitOperationFailed => {
    const baseMessage = context ?? `Git ${operation} failed`;
    const reason = foreignReason(error);

    return new GitOperationFailed({
      operation,
      detail: redactCredentialText(
        reason === undefined ? baseMessage : `${baseMessage}: ${reason}`,
      ),
      cause: error,
    });
  };

/** Read policy before acquiring scratch storage or returning a previously selected Git resource. */
export const requireGitExecution = (operation: GitOperation) =>
  Effect.flatMap(NetworkDisabled, (offline) =>
    offline
      ? Effect.fail(
          new GitOperationFailed({
            operation,
            detail:
              "network-required: --offline refuses Git execution without enforced network isolation.",
          }),
        )
      : Effect.void,
  );

/**
 * Refuse unisolated Git execution offline and interrupt children that stop responding.
 *
 * @public The deadline test loads this from the built module in a child process.
 */
export const withGitOperationBoundary =
  (
    operation: GitOperation,
    duration: Duration.Input = Duration.minutes(5),
  ): (<A, R>(
    effect: Effect.Effect<A, GitOperationFailed, R>,
  ) => Effect.Effect<A, GitOperationFailed, R>) =>
  <A, R>(
    effect: Effect.Effect<A, GitOperationFailed, R>,
  ): Effect.Effect<A, GitOperationFailed, R> =>
    requireGitExecution(operation).pipe(
      Effect.andThen(effect),
      Effect.timeoutOrElse({
        duration,
        orElse: () =>
          Effect.fail(
            new GitOperationFailed({
              operation,
              detail: `Git ${operation} exceeded its operation deadline`,
            }),
          ),
      }),
      Effect.withSpan("axm.git.operation", {
        attributes: {
          "axm.git.operation": operation,
          "axm.work.executed": 1,
        },
      }),
    );

const toPosixPath = (value: string, separator: string): string =>
  separator === "/" ? value : value.split(separator).join("/");

const relativeTreePath = (
  repositoryDirectory: string,
  repositoryPath: string,
): string | undefined => {
  if (repositoryDirectory === ".") return repositoryPath;
  const prefix = `${repositoryDirectory}/`;
  return repositoryPath.startsWith(prefix) ? repositoryPath.slice(prefix.length) : undefined;
};

const parseHeadBlobs = (
  output: string,
  repositoryDirectory: string,
): ReadonlyMap<string, { readonly mode: string; readonly objectId?: string }> => {
  const blobs = new Map<string, { readonly mode: string; readonly objectId?: string }>();
  for (const record of output.split("\0")) {
    if (record.length === 0) continue;
    const separator = record.indexOf("\t");
    if (separator < 0) throw new Error(`Unexpected ls-tree output: ${record}`);
    const [mode, objectType, objectId] = record.slice(0, separator).split(" ");
    if (mode === undefined || objectType === undefined || objectId === undefined) {
      throw new Error(`Unexpected ls-tree output: ${record}`);
    }
    if (objectType !== "blob" || (!mode.startsWith("100") && mode !== "120000")) continue;
    const path = relativeTreePath(repositoryDirectory, record.slice(separator + 1));
    if (path !== undefined) blobs.set(path, { mode, objectId });
  }
  return blobs;
};

const readHeadRevision = async (git: SimpleGit): Promise<string | undefined> => {
  try {
    return (await git.revparse(["--verify", "HEAD"])).trim();
  } catch (cause) {
    try {
      const symbolicRef = (await git.raw(["symbolic-ref", "--quiet", "HEAD"])).trim();
      const refObject = (
        await git.raw(["for-each-ref", "--format=%(objectname)", symbolicRef])
      ).trim();
      if (refObject.length === 0) return undefined;
      throw cause;
    } catch {
      throw cause;
    }
  }
};

/** One raw payload-entry difference between a Git HEAD subtree and the working tree. */
export interface GitDirectoryDifference {
  readonly path: string;
  readonly change: "added" | "modified" | "deleted";
  readonly headKind?: "file" | "directory" | "symlink";
  readonly workingKind?: "file" | "directory" | "symlink";
  readonly headObject?: string;
  readonly workingObject?: string;
}

/**
 * What a comparison observed of its repository's HEAD: the same for every
 * directory of that repository until something commits to it.
 */
export type GitHeadFacts =
  | { readonly kind: "no-head" }
  | { readonly kind: "head"; readonly revision: string; readonly objectFormat: "sha1" | "sha256" };

/**
 * What a caller already observed of one current payload entry without
 * following it: a link's raw target, an empty directory, or a regular file's
 * executable bit with, when it read them, its bytes.
 */
export type GitPayloadObservation =
  | { readonly kind: "link"; readonly target: string }
  | { readonly kind: "directory" }
  | { readonly kind: "file"; readonly executable: boolean; readonly bytes?: Uint8Array };

/** Git evidence for one directory, before feature-specific archive filtering. */
export interface GitDirectoryComparisonResult {
  readonly repositoryRoot: string;
  readonly repositoryDirectory: string;
  readonly headRevision?: string;
  readonly differences: ReadonlyArray<GitDirectoryDifference>;
  /** The repository HEAD facts this comparison observed or was given. */
  readonly head?: GitHeadFacts;
}

// -----------------------------------------------------------------------------
// Git Operations
// -----------------------------------------------------------------------------

/**
 * Shallow clone a git repository (depth 1, single branch).
 * Significantly faster than a full clone for read-only use cases like skill discovery.
 *
 * @param url - Repository URL (HTTPS or SSH)
 * @param destination - Local path to clone to
 * @param ref - Optional git ref (branch or tag) to clone
 * @returns Effect that resolves on success or fails with GitError
 *
 * @experimental This API is unstable and may change without notice.
 */
export const shallowClone = Effect.fn("Git.shallowClone")(function* (
  url: string,
  destination: string,
  ref?: string,
) {
  if (ref !== undefined && Schema.is(GitObjectIdSchema)(ref)) {
    return yield* shallowFetchCommit(url, destination, ref);
  }
  const path = yield* Path.Path;
  return yield* withGitRequestPermit(
    url,
    Effect.tryPromise({
      try: (signal) =>
        createGit(path.dirname(destination), signal).clone(url, destination, [
          "--depth",
          "1",
          "--single-branch",
          ...(ref ? ["--branch", ref] : []),
        ]),
      catch: mapGitError("clone", `Failed to shallow clone ${url}`),
    }),
  );
}, withGitOperationBoundary("clone"));

/** Initialize a shallow checkout at one immutable, remote-reachable commit. */
export const shallowFetchCommit = Effect.fn("Git.shallowFetchCommit")(function* (
  url: string,
  destination: string,
  commit: string,
) {
  const mapError = mapGitError(
    "fetch-commit",
    `Failed to fetch recorded commit ${commit} from ${url}`,
  );
  yield* Schema.decodeUnknownEffect(GitObjectIdSchema)(commit).pipe(Effect.mapError(mapError));
  yield* Effect.tryPromise({
    try: async (signal) => {
      const git = createGit(destination, signal);
      await git.raw(["init", `--object-format=${commit.length === 40 ? "sha1" : "sha256"}`]);
      await git.addRemote("origin", url);
    },
    catch: mapError,
  });
  yield* withGitRequestPermit(
    url,
    Effect.tryPromise({
      try: (signal) =>
        createGit(destination, signal).raw(["fetch", "--depth", "1", "origin", commit]),
      catch: mapError,
    }),
  );
  yield* Effect.tryPromise({
    try: (signal) => createGit(destination, signal).raw(["checkout", "--detach", "FETCH_HEAD"]),
    catch: mapError,
  });
}, withGitOperationBoundary("fetch-commit"));

const observeRemoteUrl = makeWorkspaceObservation<Option.Option<string>, GitOperationFailed>();
const observeExactTag = makeWorkspaceObservation<Option.Option<string>, GitOperationFailed>();

const parseRemoteRefs = (output: string): GitRemoteRefs => {
  const branches = new Map<string, string>();
  const tags = new Set<string>();
  let head: string | undefined;
  const isObjectId = Schema.is(GitObjectIdSchema);
  for (const line of output.split("\n")) {
    const [objectId, ref] = line.trim().split(/\s+/u);
    if (!isObjectId(objectId) || ref === undefined) continue;
    if (ref === "HEAD") head = objectId;
    else if (ref.startsWith("refs/heads/")) branches.set(ref.slice("refs/heads/".length), objectId);
    else if (ref.startsWith("refs/tags/"))
      tags.add(ref.slice("refs/tags/".length).replace(/\^\{\}$/u, ""));
  }
  return Object.freeze({
    ...(head === undefined ? {} : { head }),
    branches: Object.freeze(Object.fromEntries(branches)),
    tags: Object.freeze([...tags]),
  });
};

/** List the remote's advertised branches and tags without cloning it. */
export const listRemoteRefs = Effect.fn("Git.listRemoteRefs")(function* (url: string) {
  const path = yield* Path.Path;
  const listing = withGitRequestPermit(
    url,
    Effect.tryPromise({
      try: (signal) =>
        createGit(path.resolve("."), signal).raw([
          "ls-remote",
          "--",
          url,
          "HEAD",
          "refs/heads/*",
          "refs/tags/*",
        ]),
      catch: mapGitError("list-remote-refs", `Failed to list remote Git refs from ${url}`),
    }).pipe(Effect.map(parseRemoteRefs)),
  );
  return yield* observeGitRemoteRefs(url, path.resolve("."), listing);
}, withGitOperationBoundary("list-remote-refs"));

/** Read one configured remote URL from a local repository. */
export const getRemoteUrl = (repoPath: string, remoteName: string) =>
  Effect.tryPromise({
    try: async (signal) => {
      const remotes = await createGit(repoPath, signal).getRemotes(true);
      const remote = remotes.find((candidate) => candidate.name === remoteName);
      const url = remote?.refs.fetch.trim();
      return url === undefined || url.length === 0 ? Option.none<string>() : Option.some(url);
    },
    catch: mapGitError("get-remote-url", `Failed to read Git remote '${remoteName}'`),
  }).pipe(
    Effect.map((value) => Object.freeze(value)),
    (load) =>
      Effect.flatMap(selectedGitTransportFingerprint, (fingerprint) =>
        observeRemoteUrl(JSON.stringify([repoPath, remoteName, fingerprint]), load),
      ),
    withGitOperationBoundary("get-remote-url"),
    Effect.withSpan("Git.getRemoteUrl"),
  );

/** Get the immutable commit checked out at HEAD. */
export const getCommitSha = (repoPath: string) =>
  Effect.tryPromise({
    try: async (signal) => (await createGit(repoPath, signal).revparse(["HEAD"])).trim(),
    catch: mapGitError("get-commit-sha", "Failed to get checked-out commit SHA"),
  }).pipe(withGitOperationBoundary("get-commit-sha"), Effect.withSpan("Git.getCommitSha"));

/** Read the single tag that points at the checked-out commit. */
export const getExactTag = (repoPath: string) =>
  Effect.tryPromise({
    try: async (signal) => {
      const tags = (await createGit(repoPath, signal).raw(["tag", "--points-at", "HEAD"]))
        .split("\n")
        .map((tag) => tag.trim())
        .filter((tag) => tag.length > 0)
        .sort();
      return tags.length === 1 ? Option.some(tags[0] ?? "") : Option.none<string>();
    },
    catch: mapGitError("get-exact-tag", "Failed to read the tag at the checked-out commit"),
  }).pipe(
    Effect.map((value) => Object.freeze(value)),
    (load) =>
      Effect.flatMap(selectedGitTransportFingerprint, (fingerprint) =>
        observeExactTag(JSON.stringify([repoPath, fingerprint]), load),
      ),
    withGitOperationBoundary("get-exact-tag"),
    Effect.withSpan("Git.getExactTag"),
  );

/**
 * Get the git tree SHA for a path within a repository.
 *
 * The tree SHA is a hash of the directory's contents at the current commit.
 * Unlike commit SHA, it is stable across rebases that don't change content.
 *
 * @param repoPath - Path to the git repository root
 * @param subPath - Optional subpath within the repository (defaults to root ".")
 * @returns Effect that resolves to the tree SHA, or fails if path is not in a git repo
 *
 * @experimental This API is unstable and may change without notice.
 */
export const getTreeSha = (repoPath: string, subPath = ".") =>
  Effect.tryPromise({
    try: async (signal) => {
      const git = createGit(repoPath, signal);

      // For root directory, use rev-parse HEAD^{tree}
      if (subPath === "." || subPath === "") {
        const result = await git.revparse(["HEAD^{tree}"]);
        return result.trim();
      }

      // For subdirectories, use ls-tree to get the tree object SHA
      // ls-tree returns: <mode> <type> <sha>\t<path>
      const result = await git.raw(["ls-tree", "HEAD", subPath]);
      const trimmed = result.trim();
      if (!trimmed) {
        throw new Error(`Path '${subPath}' not found in repository`);
      }
      // Parse the output: "040000 tree <sha>\t<path>" or "100644 blob <sha>\t<path>"
      const parts = trimmed.split(/\s+/);
      if (parts[0] !== "040000" || parts[1] !== "tree")
        throw new Error(`Path '${subPath}' is not a directory tree`);
      const sha = Option.getOrThrowWith(
        Array.get(parts, 2),
        () => new Error(`Unexpected ls-tree output: ${trimmed}`),
      );
      return sha;
    },
    catch: mapGitError("get-tree-sha", `Failed to get tree SHA for '${subPath}'`),
  }).pipe(withGitOperationBoundary("get-tree-sha"), Effect.withSpan("Git.getTreeSha"));

const supportedObjectFormat = (objectFormat: string): "sha1" | "sha256" => {
  if (objectFormat === "sha1" || objectFormat === "sha256") return objectFormat;
  throw new Error(`Unsupported Git object format: ${objectFormat}`);
};

/**
 * Compare an exact set of current payload entries with the corresponding Git
 * HEAD subtree. The caller owns which current paths belong to its material
 * boundary; deleted HEAD paths remain present in the returned difference set
 * so that boundary can classify them too. A caller that compared another
 * directory of the same repository within the same read may pass the HEAD
 * facts that comparison returned; the HEAD subtree of this directory is still
 * listed. A caller that already observed current entries within the same read
 * may hand each over once; every entry it did not observe is read here.
 */
export const compareDirectoryToHead = Effect.fn("Git.compareDirectoryToHead")(
  function* (
    repositoryRoot: string,
    directory: string,
    currentPaths: ReadonlyArray<string>,
    prior?: {
      readonly head?: GitHeadFacts;
      readonly takeObservation?: (currentPath: string) => GitPayloadObservation | undefined;
    },
  ): Effect.fn.Return<
    GitDirectoryComparisonResult,
    GitOperationFailed | PlatformError.PlatformError,
    FileSystem.FileSystem | Path.Path
  > {
    const path = yield* Path.Path;
    const fs = yield* FileSystem.FileSystem;
    const repositoryDirectory = toPosixPath(path.relative(repositoryRoot, directory), path.sep);
    const normalizedDirectory = repositoryDirectory.length === 0 ? "." : repositoryDirectory;
    const known = prior?.head;
    const head =
      known?.kind === "no-head"
        ? undefined
        : yield* Effect.tryPromise({
            try: async (signal) => {
              const git = createGit(repositoryRoot, signal);
              const revision = known === undefined ? await readHeadRevision(git) : known.revision;
              if (revision === undefined) return undefined;
              const treeOutput = await git.raw([
                "ls-tree",
                "-r",
                "-z",
                "--full-tree",
                "HEAD",
                "--",
                normalizedDirectory,
              ]);
              const objectFormat =
                known === undefined
                  ? supportedObjectFormat((await git.revparse(["--show-object-format"])).trim())
                  : known.objectFormat;
              return {
                revision,
                blobs: parseHeadBlobs(treeOutput, normalizedDirectory),
                objectFormat,
              };
            },
            catch: mapGitError("compare-directory-to-head"),
          });
    if (head === undefined) {
      return {
        repositoryRoot,
        repositoryDirectory: normalizedDirectory,
        differences: [...currentPaths]
          .sort((a, b) => a.localeCompare(b))
          .map((currentPath) => ({ path: currentPath, change: "added" as const })),
        head: { kind: "no-head" },
      } satisfies GitDirectoryComparisonResult;
    }

    // Git hashes a link's raw target, not its referent. Read payload entries
    // without following links so dangling links and cycles remain comparable.
    const workingBlobs = yield* Effect.gen(function* () {
      const blobs = new Map<string, { readonly mode: string; readonly objectId?: string }>();
      let count = 0;
      let byteCount = 0;
      return yield* Effect.gen(function* () {
        for (const currentPath of currentPaths) {
          const absolute = path.join(directory, currentPath);
          const observed = prior?.takeObservation?.(currentPath);
          let bytes: Uint8Array;
          let mode: string;
          if (observed?.kind === "directory") {
            blobs.set(currentPath, { mode: "040000" });
            continue;
          }
          if (observed?.kind === "link") {
            bytes = new TextEncoder().encode(observed.target);
            mode = "120000";
          } else if (observed?.kind === "file") {
            bytes = observed.bytes ?? (yield* fs.readFile(absolute));
            mode = observed.executable ? "100755" : "100644";
          } else {
            const target = yield* fs.readLink(absolute).pipe(Effect.option);
            if (Option.isSome(target)) {
              bytes = new TextEncoder().encode(target.value);
              mode = "120000";
            } else {
              const info = yield* fs.stat(absolute);
              if (info.type === "Directory") {
                // Git cannot represent an empty directory; report it as added without
                // inventing a Git blob identity for it.
                blobs.set(currentPath, { mode: "040000" });
                continue;
              }
              if (info.type !== "File") {
                return yield* new GitOperationFailed({
                  operation: "compare-directory-to-head",
                  detail: `Unsupported payload entry: ${currentPath}`,
                });
              }
              bytes = yield* fs.readFile(absolute);
              mode = (info.mode & 0o111) === 0 ? "100644" : "100755";
            }
          }
          const frame = `blob ${bytes.byteLength}\0`;
          const objectId = createHash(head.objectFormat).update(frame).update(bytes).digest("hex");
          count++;
          byteCount += Buffer.byteLength(frame) + bytes.byteLength;
          blobs.set(currentPath, { mode, objectId });
        }
        return blobs;
      }).pipe(
        Effect.ensuring(
          Effect.suspend(() =>
            annotateWork({
              "axm.work.count": count,
              "axm.work.bytes": byteCount,
            }),
          ),
        ),
      );
    }).pipe((effect) => withWork("axm.hash.git-payload", effect));
    const allPaths = [...new Set([...head.blobs.keys(), ...workingBlobs.keys()])].sort((a, b) =>
      a.localeCompare(b),
    );
    const differences = allPaths.flatMap((currentPath): ReadonlyArray<GitDirectoryDifference> => {
      const previous = head.blobs.get(currentPath);
      const current = workingBlobs.get(currentPath);
      if (previous?.objectId === current?.objectId && previous?.mode === current?.mode) return [];
      return [
        {
          path: currentPath,
          change: previous === undefined ? "added" : current === undefined ? "deleted" : "modified",
          ...(previous?.objectId === undefined ? {} : { headObject: previous.objectId }),
          ...(previous === undefined
            ? {}
            : { headKind: previous.mode === "120000" ? ("symlink" as const) : ("file" as const) }),
          ...(current === undefined
            ? {}
            : {
                workingKind:
                  current.mode === "120000"
                    ? ("symlink" as const)
                    : current.mode === "040000"
                      ? ("directory" as const)
                      : ("file" as const),
              }),
          ...(current?.objectId === undefined ? {} : { workingObject: current.objectId }),
        },
      ];
    });
    return {
      repositoryRoot,
      repositoryDirectory: normalizedDirectory,
      headRevision: head.revision,
      differences,
      head: { kind: "head", revision: head.revision, objectFormat: head.objectFormat },
    } satisfies GitDirectoryComparisonResult;
  },
  (effect, _repositoryRoot, directory) =>
    effect.pipe(
      Effect.mapError((cause) =>
        cause instanceof GitOperationFailed
          ? cause
          : mapGitError(
              "compare-directory-to-head",
              `Failed to compare '${directory}' with Git HEAD`,
            )(cause),
      ),
      withGitOperationBoundary("compare-directory-to-head"),
    ),
);
