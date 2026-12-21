import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Predicate from "effect/Predicate";

import {
  ForkExtensionConflict,
  ForkExtensionFailed,
  ForkExtensionInvalid,
} from "./authored-extension-errors.js";
import {
  ManifestIdentitySchema,
  readManifestJsonSyntax,
  manifestSchemaForType,
  type ManifestIdentity,
} from "@agentxm/extension-content";
import type {
  ExtensionFqnParts,
  ExtensionName,
  ExtensionType,
} from "@agentxm/extension-model/unstable/extensions/common";
import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import { copyExtensionDirectory, observeCopySource } from "@agentxm/workspace-kernel/acquisition";
import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";
import { INITIAL_EXTENSION_VERSION } from "./initial-version.js";

/** The source's version history, which describes releases the fork never made. */
const ROOT_CHANGELOG = "CHANGELOG.md";

export interface ForkExtensionDirectoryArgs {
  readonly sourceDir: string;
  readonly targetDir: string;
  readonly sourceIdentity: {
    readonly owner: Handle;
    readonly type: ExtensionType;
    readonly name: ExtensionName;
    readonly version: string;
  };
  readonly target: ExtensionFqnParts;
}

const readJson = (
  filePath: string,
): Effect.Effect<
  { readonly raw: unknown; readonly bytes: Uint8Array },
  ForkExtensionInvalid,
  FileSystem.FileSystem
> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const bytes = yield* fs
      .readFile(filePath)
      .pipe(
        Effect.mapError(
          (cause) =>
            new ForkExtensionInvalid({ detail: `Manifest could not be read: ${filePath}`, cause }),
        ),
      );
    const raw = yield* readManifestJsonSyntax(new TextDecoder().decode(bytes), filePath).pipe(
      Effect.mapError(
        (cause) =>
          new ForkExtensionInvalid({
            detail: `Manifest contains invalid JSON: ${filePath}`,
            cause,
          }),
      ),
    );
    return { raw, bytes };
  });

const validateSourceIdentity = (
  actual: ManifestIdentity,
  expected: ForkExtensionDirectoryArgs["sourceIdentity"],
): Effect.Effect<void, ForkExtensionConflict> =>
  actual.owner === expected.owner &&
  actual.type === expected.type &&
  actual.name === expected.name &&
  actual.version === expected.version
    ? Effect.void
    : new ForkExtensionConflict({
        detail: `Fork source changed after it was resolved; expected ${expected.owner}/${expected.type}/${expected.name}@${expected.version}`,
      });

/**
 * Whether a manifest names `file` anywhere, as a subagent's instructions or a
 * hook's entrypoint may name a root file. Such a file is content, not history.
 */
const manifestNames = (value: unknown, file: string): boolean =>
  value === file ||
  (typeof value === "object" &&
    value !== null &&
    Object.values(value).some((child) => manifestNames(child, file)));

/**
 * Refuse links that do not resolve inside the source, returning what the walk
 * observed so the copy that immediately follows need not list the tree or read
 * its links again. Unless the manifest names it as content, the source's root
 * CHANGELOG.md describes releases the fork never made, so the observation
 * leaves it out and the copy never writes it; a nested src/CHANGELOG.md is
 * payload and stays.
 */
const validateContainedSymlinks = (
  sourceRoot: string,
  manifest: { readonly relativePath: string; readonly bytes: Uint8Array },
  keepRootChangelog: boolean,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const realRoot = yield* fs.realPath(sourceRoot).pipe(
      Effect.mapError(
        (cause) =>
          new ForkExtensionInvalid({
            detail: `Fork source could not be resolved: ${sourceRoot}`,
            cause,
          }),
      ),
    );
    const entries = yield* fs.readDirectory(sourceRoot, { recursive: true }).pipe(
      Effect.mapError(
        (cause) =>
          new ForkExtensionInvalid({
            detail: `Fork source could not be inspected: ${sourceRoot}`,
            cause,
          }),
      ),
    );
    const listing = yield* Effect.forEach(
      entries,
      (relativePath) =>
        Effect.gen(function* () {
          const entry = path.join(sourceRoot, relativePath);
          const unreadable = (cause: unknown) =>
            new ForkExtensionInvalid({
              detail: `Fork source could not be inspected: ${entry}`,
              cause,
            });
          const info = yield* fs.lstat(entry).pipe(Effect.mapError(unreadable));
          if (relativePath === ROOT_CHANGELOG && info.type !== "Directory" && !keepRootChangelog)
            return undefined;
          if (info.type !== "SymbolicLink") return [relativePath, Option.none<string>()] as const;
          const link = yield* fs.readLink(entry).pipe(Effect.mapError(unreadable));
          const realTarget = yield* fs.realPath(entry).pipe(
            Effect.mapError(
              (cause) =>
                new ForkExtensionInvalid({
                  detail: `Fork source contains an unresolved symlink: ${entry}`,
                  cause,
                }),
            ),
          );
          const contained =
            realTarget === realRoot || realTarget.startsWith(`${realRoot}${path.sep}`);
          if (!contained) {
            return yield* new ForkExtensionInvalid({
              detail: `Fork source symlink escapes the package root: ${entry}`,
            });
          }
          return [relativePath, Option.some(link)] as const;
        }),
      { concurrency: 16 },
    );
    const copied = listing.filter((entry) => entry !== undefined);
    return {
      observation: yield* observeCopySource(sourceRoot, copied, manifest),
      changelogOmitted: copied.length < listing.length,
    };
  });

/** What a fork wrote: its manifest text, and whether it left the source's changelog behind. */
export interface ForkedExtension {
  readonly manifestText: string;
  readonly changelogOmitted: boolean;
}

/**
 * Copy the source package to `targetDir` without its root CHANGELOG.md and
 * rewrite its manifest to the target identity, returning the exact manifest
 * text it wrote there and whether it left a changelog out.
 */
export const forkExtensionDirectory = (
  args: ForkExtensionDirectoryArgs,
): Effect.Effect<
  ForkedExtension,
  ForkExtensionInvalid | ForkExtensionConflict | ForkExtensionFailed,
  FileSystem.FileSystem | Path.Path
> =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    if (args.sourceIdentity.type !== args.target.type) {
      return yield* new ForkExtensionInvalid({
        detail: `Cannot fork ${args.sourceIdentity.type} as ${args.target.type}; source and target types must match`,
      });
    }
    const targetExists = yield* fs.exists(args.targetDir).pipe(
      Effect.mapError(
        (cause) =>
          new ForkExtensionFailed({
            detail: `Fork target could not be inspected: ${args.targetDir}`,
            cause,
          }),
      ),
    );
    if (targetExists) {
      return yield* new ForkExtensionConflict({
        detail: `Fork target already exists: ${args.targetDir}`,
      });
    }
    const sourceManifestPath = path.join(
      args.sourceDir,
      manifestFilenameForType(args.sourceIdentity.type),
    );
    const { raw, bytes } = yield* readJson(sourceManifestPath).pipe(
      Effect.provideService(FileSystem.FileSystem, fs),
    );
    const identity = yield* Schema.decodeUnknownEffect(ManifestIdentitySchema)(raw).pipe(
      Effect.mapError(
        (cause) =>
          new ForkExtensionInvalid({
            detail: `Fork source manifest identity is invalid: ${sourceManifestPath}`,
            cause,
          }),
      ),
    );
    yield* validateSourceIdentity(identity, args.sourceIdentity);
    if (!Predicate.isReadonlyObject(raw)) {
      return yield* new ForkExtensionInvalid({
        detail: `Fork source manifest must contain a JSON object: ${sourceManifestPath}`,
      });
    }
    // The walk's observation lives only for the copy that immediately follows
    // it; nothing writes the source in between.
    const { observation: sourceObservation, changelogOmitted } = yield* validateContainedSymlinks(
      args.sourceDir,
      {
        relativePath: path.basename(sourceManifestPath),
        bytes,
      },
      manifestNames(raw, ROOT_CHANGELOG),
    ).pipe(
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.provideService(Path.Path, path),
    );
    yield* copyExtensionDirectory(args.sourceDir, args.targetDir, { sourceObservation }).pipe(
      Effect.mapError(
        (cause) =>
          new ForkExtensionFailed({
            detail: `Failed to copy AXM package from ${args.sourceDir} to ${args.targetDir}`,
            cause,
          }),
      ),
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.provideService(Path.Path, path),
    );
    const targetManifestPath = path.join(args.targetDir, manifestFilenameForType(args.target.type));
    const rewritten = {
      ...raw,
      owner: args.target.owner,
      type: args.target.type,
      name: args.target.name,
      version: INITIAL_EXTENSION_VERSION,
    };
    const manifestText = `${JSON.stringify(rewritten, null, 2)}\n`;
    yield* fs.writeFileString(targetManifestPath, manifestText).pipe(
      Effect.mapError(
        (cause) =>
          new ForkExtensionFailed({
            detail: `Fork target manifest could not be written: ${targetManifestPath}`,
            cause,
          }),
      ),
    );
    yield* Schema.decodeUnknownEffect(manifestSchemaForType(args.target.type))(rewritten).pipe(
      Effect.mapError(
        (cause) =>
          new ForkExtensionInvalid({
            detail: `Fork target manifest is invalid: ${targetManifestPath}`,
            cause,
          }),
      ),
    );
    return { manifestText, changelogOmitted };
  });
