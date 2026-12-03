/**
 * Tests for `makeScopedStateApi` — the cached, requirement-free settings and
 * lockfile loaders that back every WorkspaceReadModel source-backed cell.
 *
 * Covers settings failure nondisclosure and that an unreadable settings or
 * lockfile file fails with an IO error rather than reading as absent.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import { LOCKFILE_NAME } from "@agentxm/extension-model/unstable/workspace-files";
import { LockfileIoError } from "../../desired/lockfile/errors.js";
import { SettingsIoError } from "../../desired/settings/errors.js";
import { makeScopedStateApi, type ScopedStateLoaders } from "../state.js";
import { decodeSettingsBytes } from "../../desired/settings/read.js";

describe("settings failure nondisclosure", () => {
  const secret = "fixture-private-credential";
  for (const [index, bytes] of [
    JSON.stringify({
      mcpServers: {
        demo: {
          connection: {
            transport: "streamable-http",
            url: "https://example.test/mcp",
            headers: { Authorization: `Bearer ${secret}` },
          },
        },
      },
    }),
    `{"mcpServers":{"token":"${secret}",`,
  ].entries()) {
    it.effect(`withholds raw MCP values from error case ${index + 1}`, () =>
      Effect.gen(function* () {
        const failure = yield* decodeSettingsBytes("/ws/axm.json", bytes).pipe(Effect.flip);
        expect(JSON.stringify(failure)).not.toContain(secret);
        expect(String(failure)).not.toContain(secret);
      }),
    );
  }
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const WORKSPACE_ROOT = "/ws";
const SETTINGS_PATH = `${WORKSPACE_ROOT}/axm.json`;
const LOCKFILE_PATH = `${WORKSPACE_ROOT}/${LOCKFILE_NAME}`;

/** A filesystem where every file exists but reading it is denied. */
const unreadableFs: FileSystem.FileSystem = FileSystem.makeNoop({
  exists: () => Effect.succeed(true),
  readFileString: (path) =>
    Effect.fail(
      PlatformError.systemError({
        _tag: "PermissionDenied",
        module: "FileSystem",
        method: "readFileString",
        description: "permission denied",
        pathOrDescriptor: path,
      }),
    ),
});

const makeApi: Effect.Effect<ScopedStateLoaders> = Effect.gen(function* () {
  const path = yield* Path.Path;
  return yield* makeScopedStateApi("project", {
    fs: unreadableFs,
    path,
    settingsPath: SETTINGS_PATH,
    lockfilePath: LOCKFILE_PATH,
  });
}).pipe(Effect.provide(Path.layer));

describe("makeScopedStateApi", () => {
  it.effect("settings fails with SettingsIoError when filesystem read fails", () =>
    Effect.gen(function* () {
      const api = yield* makeApi;
      const err = yield* Effect.flip(api.settings);
      expect(err).toBeInstanceOf(SettingsIoError);
      expect(err.path).toBe(SETTINGS_PATH);
    }),
  );

  it.effect("lockfile fails with LockfileIoError when filesystem read fails", () =>
    Effect.gen(function* () {
      const api = yield* makeApi;
      const err = yield* Effect.flip(api.lockfile);
      expect(err).toBeInstanceOf(LockfileIoError);
      expect(err.path).toBe(LOCKFILE_PATH);
    }),
  );
});
