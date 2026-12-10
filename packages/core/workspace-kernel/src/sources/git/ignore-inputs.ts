import { annotateWork, withWork } from "@agentxm/host-primitives/work-observation";
import * as crypto from "node:crypto";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import type { SelectionRule } from "../../acquisition/index.js";
import { isLexicallyWithin, isNotFound } from "@agentxm/host-primitives";
import { findGitRoot } from "../../locations/index.js";

class IgnoreDiscoveryFailed extends Data.TaggedError("IgnoreDiscoveryFailed")<{
  readonly detail: string;
  readonly cause?: unknown;
}> {}

interface IgnoreSnapshot {
  readonly boundaryRoot: string;
  readonly packageDirectory: string;
  readonly rules: ReadonlyArray<SelectionRule>;
  readonly fingerprint: string;
  /** The Git root the walk from the package found, when this observation walked for one. */
  readonly gitRoot?: Option.Option<string>;
}

let emptyRootFingerprint: string | undefined;

/** Rediscover every time, including missing ancestor files and newly created nested files. */
export const observeGitIgnoreInputs = (input: {
  readonly packageRoot: string;
  /** Acquisition callers supply the original source boundary. */
  readonly boundaryRoot?: string;
}) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const packageRoot = path.resolve(input.packageRoot);
    const gitRoot = input.boundaryRoot === undefined ? yield* findGitRoot(packageRoot) : undefined;
    const boundaryRoot =
      input.boundaryRoot === undefined
        ? Option.getOrElse(gitRoot ?? Option.none(), () => packageRoot)
        : path.resolve(input.boundaryRoot);
    if (!isLexicallyWithin(path, boundaryRoot, packageRoot)) {
      return yield* new IgnoreDiscoveryFailed({
        detail: "The package is outside its ignore discovery boundary.",
      });
    }
    const packageDirectory = path.relative(boundaryRoot, packageRoot).split(path.sep).join("/");
    const directories: Array<string> = [];
    let ancestor = packageRoot;
    while (true) {
      directories.unshift(ancestor);
      if (ancestor === boundaryRoot) break;
      ancestor = path.dirname(ancestor);
    }
    const pending = [packageRoot];
    while (pending.length > 0) {
      const directory = pending.pop();
      if (directory === undefined) break;
      for (const name of [...(yield* fs.readDirectory(directory))].sort().reverse()) {
        if (name === ".git" || name === ".gitignore") continue;
        const absolute = path.join(directory, name);
        const entry = yield* fs.lstat(absolute);
        if (entry.type === "Directory") {
          directories.push(absolute);
          pending.push(absolute);
        }
      }
    }
    directories.sort((left, right) => {
      const depth = (value: string) => path.relative(boundaryRoot, value).split(path.sep).length;
      return depth(left) - depth(right) || left.localeCompare(right);
    });
    const rules: Array<SelectionRule> = [];
    const observed: Array<{ readonly file: string; readonly contents: string }> = [];
    for (const directory of directories) {
      const absolute = path.join(directory, ".gitignore");
      const info = yield* fs
        .lstat(absolute)
        .pipe(Effect.catchIf(isNotFound, () => Effect.succeed(undefined)));
      if (info?.type === "SymbolicLink") {
        return yield* new IgnoreDiscoveryFailed({
          detail: "A publication .gitignore must be a regular file, not a symbolic link.",
        });
      }
      if (info === undefined) continue;
      // Git does not follow symbolic links when accessing a .gitignore file.
      if (info.type !== "File") {
        return yield* new IgnoreDiscoveryFailed({
          detail: "A publication .gitignore must be a regular file.",
        });
      }
      const contents = yield* fs.readFileString(absolute);
      const file = path.relative(boundaryRoot, absolute).split(path.sep).join("/");
      const baseDirectory = path.relative(boundaryRoot, directory).split(path.sep).join("/");
      observed.push({ file, contents });
      contents.split(/\r?\n/).forEach((pattern, index) => {
        if (pattern === "" || pattern.startsWith("#")) return;
        rules.push({
          pattern,
          baseDirectory,
          origin: { kind: "gitignore", file, line: index + 1 },
        });
      });
    }
    const fingerprint = yield* Effect.gen(function* () {
      const emptyRoot = packageDirectory === "" && observed.length === 0;
      if (emptyRoot && emptyRootFingerprint !== undefined) return emptyRootFingerprint;
      const input = JSON.stringify({ packageDirectory, observed });
      const digest = crypto.createHash("sha256").update(input).digest("hex");
      if (emptyRoot) emptyRootFingerprint = digest;
      yield* annotateWork({
        "axm.work.count": 1,
        "axm.work.bytes": Buffer.byteLength(input),
      });
      return digest;
    }).pipe((effect) => withWork("axm.hash.git-ignore", effect));
    return {
      boundaryRoot,
      packageDirectory,
      rules,
      fingerprint,
      ...(gitRoot === undefined ? {} : { gitRoot }),
    } satisfies IgnoreSnapshot;
  }).pipe(
    Effect.mapError((cause) =>
      cause instanceof IgnoreDiscoveryFailed
        ? cause
        : new IgnoreDiscoveryFailed({
            detail: "Cannot read publication ignore inputs.",
            cause,
          }),
    ),
  );
