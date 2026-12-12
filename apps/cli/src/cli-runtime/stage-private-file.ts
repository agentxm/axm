import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

/**
 * Write a complete private file beside its destination for exclusive publication
 * by hard link. Cleanup owns only the directory this scope actually acquired.
 * Failure to remove it cannot undo or invalidate a successful publication.
 */
export const stagePrivateFile = Effect.fnUntraced(function* (destination: string, content: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const temporary = yield* Effect.acquireRelease(
    fs.makeTempDirectory({ directory: path.dirname(destination), prefix: ".axm-" }),
    (directory) => fs.remove(directory, { recursive: true, force: true }).pipe(Effect.ignore),
  );
  const staged = path.join(temporary, "content");
  yield* fs.writeFileString(staged, content, { flag: "wx", mode: 0o600 });
  return staged;
});
