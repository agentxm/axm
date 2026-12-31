import { createHash } from "node:crypto";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { resolveAxmCacheRoot, writeFileAtomic } from "@agentxm/host-primitives";
import type { MigrationRow } from "@agentxm/workspace-features/lifecycle";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

// One replaceable fingerprint per workspace and extension. No publisher text,
// workspace path or registry address is stored. Cache loss only repeats a review.
const entry = Effect.fn("Migration.acknowledgement")(function* (row: MigrationRow) {
  const location = yield* WorkspaceLocation;
  const path = yield* Path.Path;
  const directory = path.join(yield* resolveAxmCacheRoot(), "migration-reviews");
  const key = digest([location.scope, location.settingsPath, row.source]);
  return { directory, file: path.join(directory, key), fingerprint: digest(row) };
});

export const previouslyKept = (row: MigrationRow) =>
  Effect.gen(function* () {
    const { file, fingerprint } = yield* entry(row);
    const fs = yield* FileSystem.FileSystem;
    return (yield* fs.readFileString(file)) === fingerprint;
  }).pipe(Effect.orElseSucceed(() => false));

export const rememberKeep = (row: MigrationRow) =>
  Effect.gen(function* () {
    const { directory, file, fingerprint } = yield* entry(row);
    const fs = yield* FileSystem.FileSystem;
    yield* fs.makeDirectory(directory, { recursive: true });
    yield* writeFileAtomic(fs, {
      targetPath: file,
      content: fingerprint,
      mapError: (failure) => failure.cause,
    });
    return true;
  }).pipe(Effect.orElseSucceed(() => false));
