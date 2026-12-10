import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import type * as Path from "effect/Path";
import type { PlatformError } from "effect/PlatformError";
import { isNotFound } from "@agentxm/host-primitives";
import {
  makeScopedStateApi,
  type ScopedDocumentGrammar,
  type ScopedStateLoaders,
} from "../observed/state.js";
import { makeAuthoredDirectoryReader } from "./directory-reader.js";
import type { RawSourceBytes } from "../desired/source-bytes.js";

type Version = (path: string) => Effect.Effect<string | undefined>;
const absent = Symbol("no file at the selected path");
type FileStamp = string | undefined | typeof absent;

/** The same receipt answers the raw and decoded document readers only after
 * the selected, still-readable file confirms its original version. */
const capture = <B extends RawSourceBytes, A, E, D>(
  file: string,
  version: (path: string) => Effect.Effect<FileStamp>,
  raw: Effect.Effect<Option.Option<B>, E>,
  decoded: Effect.Effect<Option.Option<A>, D>,
) =>
  Effect.gen(function* () {
    let stamp: FileStamp;
    const initial = yield* Effect.cached(
      Effect.gen(function* () {
        const before = yield* version(file).pipe(
          Effect.withSpan("axm.content.initial-version-before-read"),
        );
        if (before === absent) {
          stamp = absent;
          return Option.none<B>();
        }
        const value = yield* raw;
        if (
          before !== undefined &&
          Option.isSome(value) &&
          (yield* version(file).pipe(Effect.withSpan("axm.content.initial-version-after-read"))) ===
            before
        )
          stamp = before;
        return value;
      }),
    );
    const initialDecoded = initial.pipe(
      Effect.flatMap((value) =>
        Option.isNone(value) ? Effect.succeed(Option.none<A>()) : decoded,
      ),
    );
    const stillCurrent = Effect.suspend(() =>
      stamp === undefined
        ? Effect.succeed(false)
        : version(file).pipe(
            Effect.withSpan("axm.content.confirm-initial-version"),
            Effect.map((current) => current === stamp),
          ),
    );
    return {
      initialRaw: initial,
      initialDecoded,
      confirmDecoded: (fallback: typeof decoded) =>
        stillCurrent.pipe(Effect.flatMap((same) => (same ? initialDecoded : fallback))),
      confirm: (
        fallbackRaw: typeof raw,
        fallbackDecoded: typeof decoded,
        allowInitialized: () => boolean,
      ) =>
        Effect.gen(function* () {
          const useInitial = yield* Effect.cached(
            // Every ordinary scope must independently reselect this exact version.
            // A mismatch retires the initialized material for subsequent decisions.
            Effect.suspend(() =>
              allowInitialized()
                ? stillCurrent.pipe(
                    Effect.tap((same) =>
                      Effect.sync(() => {
                        if (!same) stamp = undefined;
                      }),
                    ),
                  )
                : Effect.succeed(false),
            ),
          );
          return {
            raw: Effect.flatMap(useInitial, (same) => (same ? initial : fallbackRaw)),
            decoded: Effect.flatMap(useInitial, (same) =>
              same ? initialDecoded : fallbackDecoded,
            ),
          };
        }),
    };
  });

export const initializedDocuments = Symbol("validated workspace documents");

/** Initial settings that an invocation can confirm when it first selects its Registry.
 * Directory listings and lock authority remain with the workspace execution. */
export const initializedSettings = Symbol("validated working settings");
type SettingsRead = ScopedStateLoaders["settings"];
export interface InitializedSettings {
  readonly fileSystem: FileSystem.FileSystem;
  readonly path: Path.Path;
  readonly read: (scope: WorkspaceScope, file: string, fallback: SettingsRead) => SettingsRead;
}

type Confirm = (
  fresh: ScopedStateLoaders,
  allowInitialized: () => boolean,
) => Effect.Effect<ScopedStateLoaders>;
export interface InitializedDocuments {
  readonly fileSystem: FileSystem.FileSystem;
  readonly path: Path.Path;
  /** Facts about the selected workspace namespace, bounded by a single physical read phase. */
  readonly authoredRoots: ReturnType<typeof makeAuthoredDirectoryReader>["forPhase"];
  readonly retireInitial: () => void;
  readonly grammarFor: (scope: WorkspaceScope) => ScopedDocumentGrammar;
  readonly forScope: (
    scope: WorkspaceScope,
    fresh: ScopedStateLoaders,
    allowInitialized: boolean,
  ) => Effect.Effect<ScopedStateLoaders>;
}

/** A selected location can reuse document syntax only for its original physical ports. */
export interface InitializedDocumentSource {
  readonly [initializedDocuments]?: InitializedDocuments;
}
export const selectedDocumentGrammar = (
  source: InitializedDocumentSource,
  scope: WorkspaceScope,
  fileSystem: FileSystem.FileSystem,
  path: Path.Path,
): ScopedDocumentGrammar | undefined => {
  const selected = source[initializedDocuments];
  return selected?.fileSystem === fileSystem && selected.path === path
    ? selected.grammarFor(scope)
    : undefined;
};

export const makeInitializedDocuments = (
  fileSystem: FileSystem.FileSystem,
  path: Path.Path,
  version: Version,
  directoryVersion?: Version,
  versionOrMissing?: (file: string) => Effect.Effect<string | undefined, PlatformError>,
) => {
  const fileVersion = (file: string): Effect.Effect<FileStamp> =>
    versionOrMissing === undefined
      ? version(file)
      : versionOrMissing(file).pipe(
          Effect.catch((error) => Effect.succeed(isNotFound(error) ? absent : undefined)),
        );
  const scopes = new Map<WorkspaceScope, Confirm>();
  const grammar = {
    project: { settings: {}, lockfile: {} },
    user: { settings: {}, lockfile: {} },
  } satisfies Record<WorkspaceScope, ScopedDocumentGrammar>;
  let initialAvailable = true;
  const settingsByScope = new Map<
    WorkspaceScope,
    { readonly file: string; readonly read: (fallback: SettingsRead) => SettingsRead }
  >();
  const directories = makeAuthoredDirectoryReader(fileSystem, path, directoryVersion);

  return {
    selectAuthoredDirectories: directories.select,
    settings: {
      fileSystem,
      path,
      read: (scope, file, fallback) => {
        const selected = settingsByScope.get(scope);
        if (selected?.file !== file) return fallback;
        const current = makeScopedStateApi(scope, {
          fs: fileSystem,
          path,
          settingsPath: file,
          lockfilePath: null,
          grammar: grammar[scope],
        }).pipe(Effect.flatMap((state) => state.settings));
        return selected.read(current);
      },
    } satisfies InitializedSettings,
    capture: (
      scope: WorkspaceScope,
      settingsPath: string,
      lockPath: string,
      source: ScopedStateLoaders,
    ) =>
      Effect.gen(function* () {
        const settings = yield* capture(
          settingsPath,
          fileVersion,
          source.settingsRaw,
          source.settings,
        );
        settingsByScope.set(scope, { file: settingsPath, read: settings.confirmDecoded });
        const lock = yield* capture(lockPath, fileVersion, source.lockfileRaw, source.lockfile);
        scopes.set(scope, (fresh, allowInitialized) =>
          Effect.gen(function* () {
            const confirmedSettings = yield* settings.confirm(
              fresh.settingsRaw,
              fresh.settings,
              allowInitialized,
            );
            const confirmedLock = yield* lock.confirm(
              fresh.lockfileRaw,
              fresh.lockfile,
              allowInitialized,
            );
            return {
              settingsRaw: confirmedSettings.raw,
              settings: confirmedSettings.decoded,
              lockfileRaw: confirmedLock.raw,
              lockfile: confirmedLock.decoded,
            };
          }),
        );
        return {
          settingsRaw: settings.initialRaw,
          settings: settings.initialDecoded,
          lockfileRaw: lock.initialRaw,
          lockfile: lock.initialDecoded,
        };
      }),
    documents: {
      grammarFor: (scope) => grammar[scope],
      fileSystem,
      path,
      authoredRoots: directories.forPhase,
      retireInitial: () => {
        initialAvailable = false;
        directories.retireInitial();
      },
      forScope: (scope, source, allowInitialized) =>
        scopes.get(scope)?.(source, () => allowInitialized && initialAvailable) ??
        Effect.succeed(source),
    } satisfies InitializedDocuments,
  };
};
