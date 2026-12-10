/** A fresh package conversion reads its native input and writes only its own scoped temporary directory. */
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { badArgument } from "effect/PlatformError";
import { isLexicallyWithin } from "@agentxm/host-primitives";
import { resolveNativeEntryWithin } from "../../locations/index.js";

export const packageStagingFileSystem = (
  host: FileSystem.FileSystem,
  path: Path.Path,
  directory: string,
) => {
  const refused = (cause?: unknown) =>
    badArgument({
      module: "FileSystem",
      method: "stagePackage",
      description: "Package staging requires a contained destination.",
      cause,
    });
  const admit = (target: string, mutation: "entry" | "content" = "content") =>
    isLexicallyWithin(path, directory, target)
      ? resolveNativeEntryWithin(target, directory).pipe(
          Effect.flatMap((address) => {
            const selected = mutation === "content" ? address.referentPath : address.entryPath;
            const sharedFile =
              mutation === "content" &&
              address.kind !== "directory" &&
              BigInt(address.links ?? "1") > 1n;
            return selected !== undefined &&
              isLexicallyWithin(path, directory, selected) &&
              !sharedFile
              ? Effect.void
              : Effect.fail(refused());
          }),
          Effect.provideService(FileSystem.FileSystem, host),
          Effect.provideService(Path.Path, path),
          Effect.mapError(refused),
        )
      : Effect.fail(refused());
  const denied = () => Effect.fail(refused());
  // Derived reads, strings, streams and sinks use these same primitives. Unneeded write
  // primitives fail closed so even an errant converter cannot change a selected workspace.
  return FileSystem.make({
    ...host,
    chown: denied,
    copy: denied,
    link: denied,
    remove: denied,
    rename: denied,
    truncate: denied,
    utimes: denied,
    makeTempDirectory: denied,
    makeTempDirectoryScoped: denied,
    makeTempFile: denied,
    makeTempFileScoped: denied,
    chmod: (target, mode) => admit(target).pipe(Effect.andThen(() => host.chmod(target, mode))),
    copyFile: (source, target) =>
      admit(target).pipe(Effect.andThen(() => host.copyFile(source, target))),
    makeDirectory: (target, options) =>
      admit(target).pipe(Effect.andThen(() => host.makeDirectory(target, options))),
    open: (target, options) =>
      options?.flag === undefined || options.flag === "r"
        ? host.open(target, options)
        : admit(target).pipe(Effect.andThen(() => host.open(target, options))),
    symlink: (referent, target) =>
      !isLexicallyWithin(path, directory, path.resolve(path.dirname(target), referent))
        ? denied()
        : admit(target, "entry").pipe(Effect.andThen(() => host.symlink(referent, target))),
    writeFile: (target, bytes, options) =>
      admit(target).pipe(Effect.andThen(() => host.writeFile(target, bytes, options))),
  });
};
