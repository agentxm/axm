import { makeAbsolutePath, type AbsolutePath } from "@agentxm/extension-model/unstable/path-types";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import {
  CanonicalNativePath,
  NativeResolutionRoot,
  resolveExistingNativeSpelling,
} from "./native-address.js";
import { observeNativeReferent, type NativeReferentObservation } from "./native-inode.js";

interface ExecutionDirectory {
  readonly root: AbsolutePath;
  readonly fs: FileSystem.FileSystem;
  readonly path: Path.Path;
  readonly spelling: Context.Service.Shape<typeof CanonicalNativePath>;
  readonly view: Context.Service.Shape<typeof NativeResolutionRoot>;
  readonly traversed: NativeReferentObservation;
}

const ExecutionRoot = Context.Reference<ExecutionDirectory | undefined>(
  "@agentxm/workspace-kernel/locations/ExecutionRoot",
  { defaultValue: () => undefined },
);

/** Return the selected root only while the filesystem, spelling and resolution context still match. */
export const selectedExecutionDirectory = Effect.gen(function* () {
  const selected = yield* ExecutionRoot;
  if (
    selected &&
    selected.fs === (yield* FileSystem.FileSystem) &&
    selected.path === (yield* Path.Path) &&
    selected.spelling === (yield* CanonicalNativePath) &&
    selected.view === (yield* NativeResolutionRoot)
  ) {
    const { root, traversed } = selected;
    return {
      root,
      traversed:
        selected.view === undefined &&
        selected.spelling?.fileSystem === selected.fs &&
        traversed.inode !== undefined &&
        traversed.birthtime !== undefined
          ? traversed
          : undefined,
    };
  }
  return undefined;
});

/** Select a traversable directory, and bind exactly the spelling and directory returned by its host. */
export const selectExistingWorkspaceRoot = (selected: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = makeAbsolutePath(path, yield* resolveExistingNativeSpelling(selected));
    // The final dot requires search permission. Retain the distinction between an
    // inaccessible directory and a selected regular file in the public error.
    const info = yield* fs
      .stat(root + path.sep + ".")
      .pipe(
        Effect.catch((failure) =>
          fs
            .stat(root)
            .pipe(
              Effect.flatMap((entry) =>
                entry.type === "Directory" ? Effect.fail(failure) : Effect.succeed(entry),
              ),
            ),
        ),
      );
    if (info.type !== "Directory")
      return yield* PlatformError.badArgument({
        module: "FileSystem",
        method: "selectExistingWorkspaceRoot",
        description: "The selected path is not a directory.",
      });
    const selection: ExecutionDirectory = {
      root,
      fs,
      path,
      spelling: yield* CanonicalNativePath,
      view: yield* NativeResolutionRoot,
      traversed: observeNativeReferent(info),
    };
    return {
      path: root,
      provide: <A, E, R>(effect: Effect.Effect<A, E, R>) =>
        Effect.provideService(effect, ExecutionRoot, selection),
    };
  });
