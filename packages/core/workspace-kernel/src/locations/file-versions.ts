import type { NativeReferentObservation } from "./native-inode.js";
import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import type { PlatformError } from "effect/PlatformError";

/** Both facts come from one native directory stat. */
export interface DirectoryEntryObservation {
  readonly version: string;
  readonly referent?: NativeReferentObservation;
}

/** A version witness is useful only for the filesystem that supplied the bytes. */
export const ReadableFileVersions = Context.Reference<
  | {
      readonly fileSystem: FileSystem.FileSystem;
      /** A namespace identity confirms a previously absent name. NotFound means the directory itself has no children. */
      readonly directoryEntryVersion?: (
        path: string,
      ) => Effect.Effect<DirectoryEntryObservation | undefined, PlatformError>;
      readonly directoryVersion?: (path: string) => Effect.Effect<string | undefined>;
      /** A definite missing path can satisfy optional and strict readers without another filesystem call. */
      readonly versionOrMissing?: (
        path: string,
      ) => Effect.Effect<string | undefined, PlatformError>;
      readonly version: (path: string) => Effect.Effect<string | undefined>;
    }
  | undefined
>("@agentxm/workspace-kernel/locations/ReadableFileVersions", { defaultValue: () => undefined });
