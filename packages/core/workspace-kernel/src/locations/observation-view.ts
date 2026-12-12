import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import { NativeResolutionRoot } from "./native-address.js";
import { isLexicallyWithin, isNotFound } from "@agentxm/host-primitives";

/** A captured read view. Snapshot facts never establish native runtime availability. */
export type NativeObservationView =
  | { readonly kind: "workspace" }
  | {
      readonly kind: "git-index";
      readonly readRoot: string;
      readonly displayRoot: string;
      readonly fingerprint: string;
    };

/**
 * A read-only filesystem over captured index bytes. Resolve links ourselves:
 * asking the host to follow a captured absolute link would consult the live tree.
 */
const observationViewFileSystem = (view: NativeObservationView) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    if (view.kind === "workspace") return fs;
    const readRoot = path.resolve(view.readRoot);
    const displayRoot = path.resolve(view.displayRoot);
    // Captured roots are capability prefixes, not arbitrary live aliases.
    const within = (root: string, candidate: string) =>
      isLexicallyWithin(path, root, candidate, { windowsPrefix: true });
    const refused = (target: string, method = "read") =>
      Effect.fail(
        PlatformError.systemError({
          _tag: "PermissionDenied",
          module: "FileSystem",
          method,
          pathOrDescriptor: target,
          description:
            "The captured Git-index view cannot access live or external filesystem state",
        }),
      );
    const resolve = (
      target: string,
      followLeaf = true,
    ): Effect.Effect<string, PlatformError.PlatformError> =>
      Effect.gen(function* () {
        let current = path.resolve(target);
        if (!within(readRoot, current)) return yield* refused(target);
        for (let links = 0; links <= 40; links += 1) {
          const segments = path
            .relative(readRoot, current)
            .split(path.sep)
            .filter((part) => part.length > 0);
          let parent = readRoot;
          let redirected = false;
          for (const [index, part] of segments.entries()) {
            const candidate = path.join(parent, part);
            if (!followLeaf && index === segments.length - 1) return candidate;
            const entry = yield* fs
              .lstat(candidate)
              .pipe(Effect.catchIf(isNotFound, () => Effect.succeed(undefined)));
            if (entry?.type !== "SymbolicLink") {
              parent = candidate;
              continue;
            }
            const link = yield* fs.readLink(candidate);
            const destination = path.isAbsolute(link)
              ? within(displayRoot, link)
                ? path.resolve(readRoot, path.relative(displayRoot, link))
                : link
              : path.resolve(parent, link);
            if (!within(readRoot, destination)) return yield* refused(target);
            current = path.resolve(destination, ...segments.slice(index + 1));
            if (!within(readRoot, current)) return yield* refused(target);
            redirected = true;
            break;
          }
          if (!redirected) return current;
        }
        return yield* refused(target, "resolve-link-cycle");
      });
    const readDirectory: FileSystem.FileSystem["readDirectory"] = (target, options) =>
      Effect.gen(function* () {
        const directory = yield* resolve(target);
        if (options?.recursive !== true) return yield* fs.readDirectory(directory);
        const entries = yield* fs.readDirectoryEntries(directory);
        const descendants = entries.map(({ name }) => name);
        for (const { name, type } of entries) {
          const child = path.join(directory, name);
          const kind = type === "Unknown" ? (yield* fs.lstat(child)).type : type;
          if (kind === "Directory") {
            descendants.push(
              ...(yield* readDirectory(child, options)).map((nested) => path.join(name, nested)),
            );
          }
        }
        return descendants;
      });
    return FileSystem.make({
      ...FileSystem.makeNoop({}),
      access: (target, options) =>
        resolve(target).pipe(Effect.flatMap((resolved) => fs.access(resolved, options))),
      readFile: (target) => resolve(target).pipe(Effect.flatMap(fs.readFile)),
      readLink: (target) => resolve(target, false).pipe(Effect.flatMap(fs.readLink)),
      realPath: (target) => resolve(target).pipe(Effect.flatMap(fs.realPath)),
      stat: (target) => resolve(target).pipe(Effect.flatMap(fs.stat)),
      lstat: (target) => resolve(target, false).pipe(Effect.flatMap(fs.lstat)),
      readDirectoryEntries: (target) =>
        resolve(target).pipe(Effect.flatMap(fs.readDirectoryEntries)),
      readDirectory,
      open: (target, options) =>
        options?.flag !== undefined && options.flag !== "r"
          ? refused(target, "open")
          : resolve(target).pipe(Effect.flatMap((resolved) => fs.open(resolved, options))),
      chmod: (target) => refused(target, "chmod"),
      chown: (target) => refused(target, "chown"),
      copy: (target) => refused(target, "copy"),
      copyFile: (target) => refused(target, "copyFile"),
      link: (target) => refused(target, "link"),
      makeDirectory: (target) => refused(target, "makeDirectory"),
      makeTempDirectory: () => refused(readRoot, "makeTempDirectory"),
      makeTempDirectoryScoped: () => refused(readRoot, "makeTempDirectoryScoped"),
      makeTempFile: () => refused(readRoot, "makeTempFile"),
      makeTempFileScoped: () => refused(readRoot, "makeTempFileScoped"),
      remove: (target) => refused(target, "remove"),
      rename: (target) => refused(target, "rename"),
      symlink: (_, target) => refused(target, "symlink"),
      truncate: (target) => refused(target, "truncate"),
      utimes: (target) => refused(target, "utimes"),
      writeFile: (target) => refused(target, "writeFile"),
    });
  });

/** Supply the captured filesystem and its native resolution boundary together. */
export const observationViewLayer = (view: NativeObservationView) =>
  Layer.effectContext(
    observationViewFileSystem(view).pipe(
      Effect.map((fs) =>
        Context.make(FileSystem.FileSystem, fs).pipe(
          Context.add(NativeResolutionRoot, view.kind === "git-index" ? view.readRoot : undefined),
        ),
      ),
    ),
  );
