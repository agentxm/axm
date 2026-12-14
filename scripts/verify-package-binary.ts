import { createRequire } from "node:module";
import platforms from "@agentxm/cli-maintenance/platforms.json" with { type: "json" };
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { sha256File } from "./sha256-file.js";
import { VerificationFailed } from "./verification-process.js";

/** Resolve from the installed wrapper, including pnpm's shared virtual store. */
export const verifyPackageBinary = Effect.fnUntraced(function* (wrapper: string, expected: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const host = platforms.find(
    ({ platform, arch }) => platform === process.platform && arch === process.arch,
  );
  if (!host) return yield* new VerificationFailed({ detail: "Unsupported verification host." });
  const manifest = yield* fs.realPath(path.join(wrapper, "package.json"));
  const native = yield* Effect.try({
    try: () => createRequire(manifest).resolve(`${host.packageName}/package.json`),
    catch: () =>
      new VerificationFailed({ detail: `Installed CLI does not resolve ${host.packageName}.` }),
  });
  const file = path.join(path.dirname(native), host.platform === "win32" ? "axm.exe" : "axm");
  const digest = yield* sha256File(fs, file);
  if (digest !== expected)
    return yield* new VerificationFailed({
      detail: `Installed ${host.packageName} differs from the verified executable.`,
    });
});
