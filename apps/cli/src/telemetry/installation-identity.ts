import { readFileStringIfPresent } from "@agentxm/host-primitives";
import { stagePrivateFile } from "../cli-runtime/stage-private-file.js";
import { resolveUserAxmHome } from "@agentxm/workspace-kernel/workspace-state";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

const INSTALLATION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

const parseInstallationId = (value: string) =>
  Effect.succeed(value.trim()).pipe(Effect.filterOrFail((id) => INSTALLATION_ID_PATTERN.test(id)));

/**
 * Load the persisted random installation identity, creating it on first use.
 * It fails when identity storage is unavailable or holds something other than
 * an identity; the caller then reports without one and never repairs the file.
 */
export const loadOrCreateInstallationId = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const axmHome = yield* resolveUserAxmHome();
  const directory = path.join(axmHome, "telemetry");
  const filePath = path.join(directory, "installation-id");
  const existing = yield* readFileStringIfPresent(fs, filePath);
  if (Option.isSome(existing)) return yield* parseInstallationId(existing.value);

  yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 });
  const candidate = globalThis.crypto.randomUUID();
  const staged = yield* stagePrivateFile(filePath, `${candidate}\n`);
  // Concurrent first use can publish only one identity. Read the winner.
  return yield* fs.link(staged, filePath).pipe(
    Effect.as(candidate),
    Effect.catchIf(
      (error) => error.reason._tag === "AlreadyExists",
      () => fs.readFileString(filePath).pipe(Effect.flatMap(parseInstallationId)),
    ),
  );
}).pipe(Effect.scoped);
