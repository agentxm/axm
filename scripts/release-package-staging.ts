import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";

interface ReleaseFileSnapshot {
  readonly path: string;
  readonly text: () => string;
}

/** Restore the authored files after packaging, including failed or interrupted builds. */
export const withReleaseFileSnapshots = <A, E, R>(
  paths: readonly string[],
  use: (snapshots: readonly ReleaseFileSnapshot[]) => Effect.Effect<A, E, R>,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    return yield* Effect.acquireUseRelease(
      Effect.forEach(paths, (path) =>
        fs.readFile(path).pipe(Effect.map((original) => ({ path, original }))),
      ),
      (snapshots) =>
        use(
          snapshots.map(({ path, original }) => ({
            path,
            // Stamping requires valid UTF-8. Restoration always uses the untouched bytes.
            text: () => new TextDecoder("utf-8", { fatal: true }).decode(original),
          })),
        ),
      // Attempt every restore and retain all typed write failures.
      (snapshots) =>
        Effect.validate(snapshots, ({ path, original }) => fs.writeFile(path, original), {
          discard: true,
        }),
    );
  });
