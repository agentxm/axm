/**
 * Materialize the repository index as an isolated, read-only lint workspace.
 *
 * Git checkout commands apply working-tree filters and line-ending conversion,
 * so they cannot represent the index byte-for-byte. This module enumerates
 * stage-0 entries, reads every unique blob through one `git cat-file --batch`
 * process, and recreates the indexed modes in a scoped temporary directory.
 */

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import type { PlatformError } from "effect/PlatformError";
import { isRelativeWithin, withoutLocalGitEnvironment } from "@agentxm/host-primitives";
import * as Stream from "effect/Stream";
import { ChildProcess } from "effect/process";
import { createHash } from "node:crypto";
import { LintStagingFailed } from "./errors.js";
import { detectGitRoot } from "@agentxm/workspace-kernel/locations";

interface StagedWorkspace {
  readonly gitRoot: string;
  readonly snapshotRoot: string;
  readonly workspaceRoot: string;
  readonly displayWorkspaceRoot: string;
  readonly fingerprint: string;
}

interface IndexEntry {
  readonly mode: string;
  readonly objectId: string;
  readonly path: string;
}

// The linting feature owns this filtered environment snapshot for its child
// processes; configuration-backed host readers serve a different boundary.
// eslint-disable-next-line no-restricted-properties -- Centralized env var access point; callers filter the snapshot before passing it to child processes
const readEnvironment = (): Readonly<Record<string, string | undefined>> => ({ ...process.env });

/** Remove repository-local variables inherited from Git hook processes. */
export const isolatedGitEnvironment = (): Record<string, string> => ({
  ...withoutLocalGitEnvironment(readEnvironment()),
  GIT_TERMINAL_PROMPT: "0",
  GIT_LFS_SKIP_SMUDGE: "1",
});

const stagedSnapshotError = (args: {
  readonly title?: string;
  readonly detail: string;
  readonly cause?: unknown;
}): LintStagingFailed =>
  new LintStagingFailed({
    category: "validation",
    title: args.title ?? "Git index snapshot failed",
    detail: args.detail,
    ...(args.cause === undefined ? {} : { cause: args.cause }),
  });

/** Keep consuming stderr through exit, retaining only a bounded diagnostic prefix. */
const diagnostic = (stream: Stream.Stream<Uint8Array, PlatformError>) =>
  stream.pipe(
    Stream.mapAccum(
      () => 16 * 1024,
      (remaining, chunk) => {
        const part = chunk.subarray(0, remaining);
        return [remaining - part.length, part.length === 0 ? [] : [part]];
      },
    ),
    Stream.decodeText(),
    Stream.mkString,
  );

const readGit = <A>(
  gitRoot: string,
  args: ReadonlyArray<string>,
  detail: string,
  consume: (
    stream: Stream.Stream<Uint8Array, PlatformError>,
  ) => Effect.Effect<A, LintStagingFailed | PlatformError, FileSystem.FileSystem>,
  input?: Uint8Array,
) =>
  Effect.gen(function* () {
    const handle = yield* ChildProcess.make("git", args, {
      cwd: gitRoot,
      env: isolatedGitEnvironment(),
      extendEnv: false,
      stdin: input === undefined ? "ignore" : Stream.make(input),
      forceKillAfter: "1 second",
    });
    const { value, stderr, status } = yield* Effect.all(
      {
        value: consume(handle.stdout),
        stderr: diagnostic(handle.stderr),
        status: handle.exitStatus,
      },
      { concurrency: 3 },
    );
    if (status._tag === "Signaled")
      return yield* stagedSnapshotError({
        detail: `${detail}: Git terminated by ${status.signal}`,
      });
    if (status.code !== 0)
      return yield* stagedSnapshotError({
        detail: `${detail}${stderr.trim().length === 0 ? "" : `: ${stderr.trim()}`}`,
      });
    return value;
  }).pipe(
    Effect.scoped,
    Effect.mapError((cause) =>
      cause._tag === "LintStagingFailed" ? cause : stagedSnapshotError({ detail, cause }),
    ),
  );

const readIndexEntries = (gitRoot: string) =>
  readGit(
    gitRoot,
    ["ls-files", "--stage", "-z"],
    "AXM could not enumerate the Git index",
    (stdout) =>
      Effect.gen(function* () {
        const hash = createHash("sha256");
        const entries: Array<IndexEntry> = [];
        // Git paths are arbitrary bytes. Reject anything we cannot represent exactly.
        const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
        const decode = (bytes?: Uint8Array) =>
          Effect.try({
            try: () => decoder.decode(bytes, { stream: bytes !== undefined }),
            catch: (cause) =>
              stagedSnapshotError({ detail: "Git index path is not valid UTF-8", cause }),
          });
        let partial = "";
        yield* Stream.runForEach(stdout, (chunk) =>
          Effect.gen(function* () {
            hash.update(chunk);
            const records = (partial + (yield* decode(chunk))).split("\0");
            partial = records.pop() ?? "";
            for (const record of records) entries.push(yield* parseIndexEntry(record));
          }),
        );
        if ((yield* decode()).length !== 0 || partial.length !== 0)
          return yield* stagedSnapshotError({ detail: "Git returned an incomplete index entry" });
        return { entries, fingerprint: `sha256:${hash.digest("hex")}` };
      }),
  );

const parseIndexEntry = Effect.fnUntraced(function* (record: string) {
  const separator = record.indexOf("\t");
  const [mode, objectId, stage] = record.slice(0, separator).split(" ");
  const path = record.slice(separator + 1);
  if (
    separator < 0 ||
    mode === undefined ||
    objectId === undefined ||
    stage === undefined ||
    path.length === 0 ||
    !/^[0-9a-f]+$/.test(objectId)
  )
    return yield* stagedSnapshotError({ detail: "Git returned an invalid index entry" });
  if (stage !== "0")
    return yield* stagedSnapshotError({
      detail:
        "The Git index contains unmerged entries. Resolve the merge conflicts and stage the result before running axm lint --staged.",
    });
  return { mode, objectId, path };
});

interface Destination {
  readonly entry: IndexEntry;
  readonly target: string;
}

const writeError = (entry: IndexEntry) => (cause: unknown) =>
  new LintStagingFailed({
    category: "internal",
    detail: `Failed to materialize staged path: ${entry.path}`,
    cause,
  });

interface Blob {
  readonly destinations: ReadonlyArray<Destination>;
  first: boolean;
  remaining: number;
  // Only symbolic links need their entire target in memory for the filesystem API.
  readonly link?: { readonly path: string; readonly decoder: InstanceType<typeof TextDecoder> };
  target: string;
}

/**
 * Git frames each blob with an ASCII header and one trailing LF. A pipe chunk can
 * end anywhere in either delimiter or body. Await each chunk's writes before
 * reading the next so append order is preserved and slow disks backpressure Git.
 */
const materializeBlobs = Effect.fnUntraced(function* (
  stream: Stream.Stream<Uint8Array, PlatformError>,
  destinations: Map<string, Array<Destination>>,
) {
  const fs = yield* FileSystem.FileSystem;
  let header = "";
  let blob: Blob | undefined;
  const decoder = new TextDecoder();
  yield* Stream.runForEach(stream, (chunk) =>
    Effect.gen(function* () {
      const writes: Array<Effect.Effect<void, LintStagingFailed>> = [];
      let cursor = 0;
      while (cursor < chunk.length) {
        if (!blob) {
          const end = chunk.indexOf(10, cursor);
          // SHA-256 hex ID, " blob " and at most 16 decimal digits for a safe integer size.
          const next = end < 0 ? chunk.length : end;
          if (header.length + next - cursor > 86)
            return yield* stagedSnapshotError({ detail: "Git returned an invalid blob header" });
          header += decoder.decode(chunk.subarray(cursor, next));
          if (end < 0) break;
          cursor = end + 1;
          const [id = "", type, length = ""] = header.split(" ");
          const files = destinations.get(id);
          const size = Number(length);
          if (!files || type !== "blob" || !/^\d+$/.test(length) || !Number.isSafeInteger(size))
            return yield* stagedSnapshotError({
              detail: `Git returned an invalid blob header: ${header}`,
            });
          destinations.delete(id);
          header = "";
          const link = files.find(({ entry }) => entry.mode === "120000");
          blob = {
            destinations: files,
            first: true,
            remaining: size,
            target: "",
            ...(link
              ? {
                  link: {
                    path: link.entry.path,
                    decoder: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }),
                  },
                }
              : {}),
          };
        }
        if (blob.remaining > 0 || blob.first) {
          const first = blob.first;
          const part = chunk.subarray(cursor, cursor + blob.remaining);
          if (part.length === 0 && blob.remaining > 0) break;
          blob.first = false;
          cursor += part.length;
          blob.remaining -= part.length;
          const { link, remaining } = blob;
          if (link)
            blob.target += yield* Effect.try({
              try: () => link.decoder.decode(part, { stream: remaining > 0 }),
              catch: (cause) =>
                stagedSnapshotError({
                  detail: `Staged symbolic-link target is not valid UTF-8: ${link.path}`,
                  cause,
                }),
            });
          for (const { entry, target } of blob.destinations) {
            if (entry.mode === "120000" && remaining > 0) continue;
            const write =
              entry.mode === "120000"
                ? fs.symlink(blob.target, target)
                : fs.writeFile(target, part, {
                    mode: entry.mode === "100755" ? 0o755 : 0o644,
                    flag: first ? "wx" : "a",
                  });
            writes.push(write.pipe(Effect.mapError(writeError(entry))));
          }
        }
        if (cursor === chunk.length) break;
        if (chunk[cursor++] !== 10)
          return yield* stagedSnapshotError({ detail: "Git returned incomplete staged blob data" });
        blob = undefined;
      }
      yield* Effect.all(writes, { concurrency: 32, discard: true });
    }),
  );
  if (blob || header || destinations.size > 0)
    return yield* stagedSnapshotError({ detail: "Git did not return every staged blob" });
});

const writeIndex = Effect.fnUntraced(function* (
  gitRoot: string,
  snapshotRoot: string,
  workspaceRoot: string,
  entries: ReadonlyArray<IndexEntry>,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const destinations = new Map<string, Array<Destination>>();
  const directories = new Map<string, (cause: unknown) => LintStagingFailed>();
  if (workspaceRoot !== snapshotRoot)
    directories.set(
      workspaceRoot,
      (cause) =>
        new LintStagingFailed({
          category: "internal",
          detail: "Failed to select Git-index workspace",
          cause,
        }),
    );
  for (const entry of entries) {
    const resolved = path.resolveWithin(snapshotRoot, entry.path);
    if (Option.isNone(resolved) || resolved.value === snapshotRoot)
      return yield* stagedSnapshotError({
        detail: `Git index path escapes the staged workspace: ${entry.path}`,
      });
    const target = resolved.value;
    if (entry.mode === "160000") {
      directories.set(target, writeError(entry));
      continue;
    }
    if (entry.mode !== "120000" && entry.mode !== "100644" && entry.mode !== "100755")
      return yield* stagedSnapshotError({
        detail: `Unsupported Git index mode '${entry.mode}' for ${entry.path}`,
      });
    directories.set(path.dirname(target), writeError(entry));
    const files = destinations.get(entry.objectId) ?? [];
    files.push({ entry, target });
    destinations.set(entry.objectId, files);
  }
  // Create all parents before publishing any symlink. Conflicting link and directory
  // names then fail on exclusive creation without following a staged link.
  yield* Effect.forEach(
    directories,
    ([directory, onError]) =>
      fs.makeDirectory(directory, { recursive: true }).pipe(Effect.mapError(onError)),
    { concurrency: 32, discard: true },
  );
  if (destinations.size === 0) return;
  yield* readGit(
    gitRoot,
    ["cat-file", "--batch"],
    "Git could not read the staged blob data",
    (stdout) => materializeBlobs(stdout, destinations),
    new TextEncoder().encode(`${[...destinations.keys()].join("\n")}\n`),
  );
});

export const materializeGitIndexWorkspace = Effect.fn("Lint.materializeGitIndexWorkspace")(
  function* (startPath: string, options: { readonly selectRepositoryRoot?: boolean } = {}) {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const resolvedStartPath = path.resolve(startPath);
    const gitRoot = yield* detectGitRoot(resolvedStartPath);

    if (Option.isNone(gitRoot)) {
      return yield* stagedSnapshotError({
        title: "Git index unavailable",
        detail: `axm lint --staged requires a Git repository; no .git entry was found from '${resolvedStartPath}'`,
      });
    }

    const displayWorkspaceRoot = options.selectRepositoryRoot ? gitRoot.value : resolvedStartPath;
    const selectedRelative = path.relative(gitRoot.value, displayWorkspaceRoot);
    if (!isRelativeWithin(path, selectedRelative)) {
      return yield* stagedSnapshotError({
        detail: `Lint path '${displayWorkspaceRoot}' is outside Git repository '${gitRoot.value}'`,
      });
    }

    const snapshotRoot = yield* fs.makeTempDirectoryScoped({ prefix: "axm-lint-git-index-" }).pipe(
      // Establish the physical boundary before the captured view restricts reads.
      // The scoped allocation still owns cleanup through its original path.
      Effect.flatMap(fs.realPath),
      Effect.mapError(
        (cause) =>
          new LintStagingFailed({
            category: "internal",
            detail: "Failed to create the temporary Git-index snapshot",
            cause,
          }),
      ),
    );
    const { entries, fingerprint } = yield* readIndexEntries(gitRoot.value);
    const workspaceRoot =
      selectedRelative.length === 0 ? snapshotRoot : path.resolve(snapshotRoot, selectedRelative);
    yield* writeIndex(gitRoot.value, snapshotRoot, workspaceRoot, entries);

    return {
      gitRoot: gitRoot.value,
      snapshotRoot,
      workspaceRoot,
      displayWorkspaceRoot,
      fingerprint,
    } satisfies StagedWorkspace;
  },
);
