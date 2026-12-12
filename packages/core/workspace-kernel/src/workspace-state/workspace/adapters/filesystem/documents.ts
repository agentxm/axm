import { NativeEntryRemoval } from "../../../../locations/index.js";
/** Filesystem encoding and transaction-aware publication of workspace documents. */

import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import { commitLockfileSnapshotUpdateAtPath } from "../../../desired/lockfile/lockfile.js";
import { LockfileValidationError } from "../../../desired/lockfile/errors.js";
import { writeSettingsAtPath } from "../../../desired/settings/settings.js";
import { SettingsWriteError } from "../../../desired/settings/errors.js";
import { selectedSettingsSource, selectedLockfileSource } from "../../../observed/state.js";
import { WorkspaceDocuments, batchableWorkspaceDocuments } from "../../documents.js";
import { readCurrentWorkspaceDocumentText } from "../../transaction-file-reads.js";
import { ensureWorkspaceTransientIgnores } from "../../runtime-ignores.js";
import { workspaceReadPhaseFor } from "../../read-phase.js";
import { WorkspaceLocation } from "../../location.js";
import { readLockfileCell, readSettingsOrDefault } from "../../state-cells.js";
import { WorkspaceFileWriteLocks } from "../../../../settlement/index.js";

export const FilesystemWorkspaceDocuments: Layer.Layer<
  WorkspaceDocuments,
  never,
  | WorkspaceLocation
  | FileSystem.FileSystem
  | Path.Path
  | WorkspaceFileWriteLocks
  | NativeEntryRemoval
> = Layer.effect(
  WorkspaceDocuments,
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const fs = yield* FileSystem.FileSystem;
    const locks = yield* WorkspaceFileWriteLocks;
    const io = Context.make(FileSystem.FileSystem, fs).pipe(
      Context.add(Path.Path, yield* Path.Path),
      Context.add(WorkspaceFileWriteLocks, locks),
      Context.add(NativeEntryRemoval, yield* NativeEntryRemoval),
    );
    const persistedResolutions = readLockfileCell(location, location.runtimeDir).pipe(
      Effect.provideContext(io),
    );
    const phaseDocuments = Effect.map(workspaceReadPhaseFor(location), (phase) => phase?.documents);
    return batchableWorkspaceDocuments({
      settings: (scope) =>
        Effect.flatMap(
          phaseDocuments,
          (selected) =>
            selected?.settings(scope) ??
            readSettingsOrDefault(
              location,
              scope === undefined
                ? location.runtimeDir
                : scope === "user"
                  ? location.userRuntimeDir
                  : location.projectRuntimeDir,
              scope,
            ).pipe(Effect.provideContext(io)),
        ),
      acceptedResolutions: Effect.flatMap(
        phaseDocuments,
        (selected) => selected?.acceptedResolutions ?? persistedResolutions,
      ),
      acceptedResolutionState: Effect.gen(function* () {
        const selected = yield* phaseDocuments;
        if (selected !== undefined) return yield* selected.acceptedResolutionState;
        const exists = yield* fs
          .exists(location.lockPath)
          .pipe(
            Effect.mapError(
              (cause) =>
                new LockfileValidationError({ path: location.lockPath, step: "probe", cause }),
            ),
          );
        if (!exists) return "missing";
        return yield* persistedResolutions.pipe(
          Effect.as("ok" as const),
          Effect.catchTag(
            [
              "LockfileIoError",
              "LockfileParseError",
              "LockfileDecodeError",
              "LockfileVersionUnsupported",
            ],
            () => Effect.succeed("invalid" as const),
          ),
        );
      }),
      writeSettings: (next, options) =>
        Effect.gen(function* () {
          if (location.scope === "project" && location.initialSettings !== undefined) {
            const exists = yield* fs.exists(location.settingsPath).pipe(
              Effect.mapError(
                (cause) =>
                  new SettingsWriteError({
                    path: location.settingsPath,
                    step: "check-target",
                    cause,
                  }),
              ),
            );
            if (!exists) yield* ensureWorkspaceTransientIgnores(location.baseDir);
          }
          yield* writeSettingsAtPath(
            location.settingsPath,
            next,
            {
              nativeRoot: location.baseDir,
              runtimeDir: location.runtimeDir,
              eligible: options?.roundTrip !== false,
              locks,
            },
            {
              selected: yield* selectedSettingsSource(location, fs, location.settingsPath),
              current: readCurrentWorkspaceDocumentText(fs, location.settingsPath),
            },
          );
        }).pipe(Effect.provideContext(io)),
      commitAcceptedResolutions: (base, next, options) =>
        Effect.gen(function* () {
          yield* commitLockfileSnapshotUpdateAtPath(
            location.lockPath,
            base,
            next,
            {
              nativeRoot: location.baseDir,
              runtimeDir: location.runtimeDir,
              eligible: options?.roundTrip === true,
              locks,
            },
            yield* selectedLockfileSource(location, fs, location.lockPath),
          );
        }).pipe(Effect.provideContext(io)),
    });
  }),
);
