import platforms from "@agentxm/cli-maintenance/platforms.json" with { type: "json" };
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import { captureReleaseCommand, releaseValidation, runReleaseCommand } from "./release-process.js";
import { sha256File } from "./sha256-file.js";

type Target = (typeof platforms)[number];
export const nativeTarget = (name: string) =>
  platforms.find(({ packageName }) => name === packageName);

// Keep the basename identical to the native installers. Keychain can authorize
// reads yet refuse a subsequent deletion when identical macOS builds differ here.
const executable = (target: Target) => (target.platform === "win32" ? "axm.exe" : "axm");

export const packNativePackage = Effect.fnUntraced(function* (
  target: Target,
  manifest: string,
  binary: string,
  license: string,
  destination: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const stage = yield* fs.makeTempDirectoryScoped({ prefix: "axm-native-package-" });
  const file = path.join(stage, executable(target));
  yield* fs.copyFile(manifest, path.join(stage, "package.json"));
  yield* fs.copyFile(license, path.join(stage, "LICENSE"));
  yield* fs.copyFile(binary, file);
  // Artifact transfer is byte-preserving but drops Unix modes.
  yield* fs.chmod(file, 0o755);
  yield* runReleaseCommand("pnpm", ["pack", "--pack-destination", path.resolve(destination)], {
    cwd: stage,
  });
}, Effect.scoped);

const selectorFields = Schema.fromJsonString(
  Schema.Struct({
    os: Schema.Tuple([Schema.String]),
    cpu: Schema.Tuple([Schema.String]),
    libc: Schema.optional(Schema.Tuple([Schema.String])),
    scripts: Schema.optional(Schema.Unknown),
    bin: Schema.optional(Schema.Unknown),
    dependencies: Schema.optional(Schema.Unknown),
    optionalDependencies: Schema.optional(Schema.Unknown),
  }),
);

export const validateNativePackage = Effect.fnUntraced(function* (
  target: Target,
  manifest: string,
  tarball: string,
  expectedDigest: string | undefined,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const fields = yield* Schema.decodeUnknownEffect(selectorFields)(manifest);
  const binary = `package/${executable(target)}`;
  const contents = (yield* captureReleaseCommand("tar", ["-tzf", tarball])).split(/\r?\n/u).sort();
  yield* releaseValidation("Verify native package layout", () => {
    if (
      fields.os[0] !== target.platform ||
      fields.cpu[0] !== target.arch ||
      fields.libc?.[0] !== (target.platform === "linux" ? "glibc" : undefined) ||
      fields.scripts !== undefined ||
      fields.bin !== undefined ||
      fields.dependencies !== undefined ||
      fields.optionalDependencies !== undefined ||
      contents.join("\n") !== [binary, "package/LICENSE", "package/package.json"].sort().join("\n")
    )
      throw new Error(`Invalid native package contract for ${target.packageName}.`);
  });
  const stage = yield* fs.makeTempDirectoryScoped({ prefix: "axm-native-verify-" });
  yield* runReleaseCommand("tar", ["-xzf", tarball, "-C", stage, binary]);
  const file = path.join(stage, binary);
  const stat = yield* fs.stat(file);
  const digest = yield* sha256File(fs, file);
  yield* releaseValidation("Verify packaged executable", () => {
    if (
      stat.type !== "File" ||
      (target.platform !== "win32" && (stat.mode & 0o100) === 0) ||
      digest !== expectedDigest
    )
      throw new Error(`Executable identity or permission mismatch for ${target.packageName}.`);
  });
}, Effect.scoped);
