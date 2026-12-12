import { createHash } from "node:crypto";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Stream from "effect/Stream";

export const EXPECTED_BINARY_ASSETS = [
  "axm-darwin-arm64",
  "axm-darwin-x64",
  "axm-linux-arm64",
  "axm-linux-x64",
  "axm-windows-x64.exe",
] as const;

export const EXPECTED_CONTENT_ASSETS = [
  "install.sh",
  "install.ps1",
  "install.cmd",
  "install.md",
  "agent-catalog.json",
  "cli-reference.json",
  "agent-extensions.schema.json",
  "axm-lock.schema.json",
  "hook.schema.json",
  "knowledge.schema.json",
  "machine-output.schema.json",
  "mcp.schema.json",
  "pack.schema.json",
  "rule.schema.json",
  "settings.schema.json",
  "skill.schema.json",
  "subagent.schema.json",
] as const;

export const CHECKSUM_MANIFEST = "SHA256SUMS";
const RELEASE_ASSET_DIRECTORY = "release-assets";
export const EXPECTED_RELEASE_ASSETS = [
  ...EXPECTED_BINARY_ASSETS,
  ...EXPECTED_CONTENT_ASSETS,
  CHECKSUM_MANIFEST,
] as const;

const checksumPattern = /^([0-9a-f]{64}) {2}([A-Za-z0-9._-]+)$/u;
const expectedBinaryNames: ReadonlySet<string> = new Set(EXPECTED_BINARY_ASSETS);

export class ReleaseAssetError extends Data.TaggedError("ReleaseAssetError")<{
  readonly message: string;
}> {}

// The platform digest API takes a complete buffer. Stream the large native
// executables through one incremental SHA-256 state per open file instead.
const sha256File = (fs: FileSystem.FileSystem, file: string) =>
  fs.stream(file).pipe(
    Stream.runFold(
      () => createHash("sha256"),
      (hash, chunk) => hash.update(chunk),
    ),
    Effect.map((hash) => hash.digest("hex")),
  );

const parseChecksumManifest = Effect.fnUntraced(function* (content: string) {
  const entries = new Map<string, string>();
  for (const line of content.split(/\r?\n/u)) {
    if (line.length === 0) continue;
    const match = checksumPattern.exec(line);
    const checksum = match?.[1];
    const name = match?.[2];
    if (checksum === undefined || name === undefined)
      return yield* new ReleaseAssetError({ message: `Malformed ${CHECKSUM_MANIFEST} entry` });
    if (!expectedBinaryNames.has(name))
      return yield* new ReleaseAssetError({
        message: `Unexpected ${CHECKSUM_MANIFEST} entry: ${name}`,
      });
    if (entries.has(name))
      return yield* new ReleaseAssetError({
        message: `Duplicate ${CHECKSUM_MANIFEST} entry: ${name}`,
      });
    entries.set(name, checksum);
  }
  return entries;
});

const requireAssets = Effect.fnUntraced(function* (
  directory: string,
  names: readonly string[],
  exact: boolean,
) {
  const fs = yield* FileSystem.FileSystem;
  const files = new Set(
    (yield* fs.readDirectoryEntries(directory))
      .filter((entry) => entry.type === "File")
      .map((entry) => entry.name),
  );
  for (const name of names) {
    if (!files.delete(name))
      return yield* new ReleaseAssetError({ message: `Release asset is missing: ${name}` });
  }
  if (exact && files.size > 0)
    return yield* new ReleaseAssetError({
      message: `Release asset is unexpected: ${[...files].sort().join(", ")}`,
    });
});

export const generateReleaseChecksums = Effect.fnUntraced(function* (directory: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* requireAssets(directory, EXPECTED_BINARY_ASSETS, false);
  const lines = yield* Effect.forEach([...EXPECTED_BINARY_ASSETS].sort(), (name) =>
    sha256File(fs, path.join(directory, name)).pipe(
      Effect.map((checksum) => `${checksum}  ${name}`),
    ),
  );
  yield* fs.writeFileString(path.join(directory, CHECKSUM_MANIFEST), `${lines.join("\n")}\n`);
});

export const validateReleaseContentAssets = (directory: string) =>
  requireAssets(directory, EXPECTED_CONTENT_ASSETS, true);

/** Return the exact checksums used to validate the binary cohort. */
export const validateReleaseAssets = Effect.fnUntraced(function* (directory: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* requireAssets(directory, EXPECTED_RELEASE_ASSETS, true);
  const entries = yield* parseChecksumManifest(
    yield* fs.readFileString(path.join(directory, CHECKSUM_MANIFEST)),
  );
  for (const name of EXPECTED_BINARY_ASSETS) {
    const expected = entries.get(name);
    if (expected === undefined)
      return yield* new ReleaseAssetError({
        message: `${CHECKSUM_MANIFEST} entry is missing: ${name}`,
      });
    const actual = yield* sha256File(fs, path.join(directory, name));
    if (actual !== expected)
      return yield* new ReleaseAssetError({ message: `Release asset checksum mismatch: ${name}` });
  }
  return entries;
});

if (import.meta.main)
  NodeRuntime.runMain(
    Effect.gen(function* () {
      if (process.argv.length > 2)
        return yield* new ReleaseAssetError({ message: "Usage: release-checksums.ts" });
      yield* generateReleaseChecksums(RELEASE_ASSET_DIRECTORY);
      const checksums = yield* validateReleaseAssets(RELEASE_ASSET_DIRECTORY);
      yield* Console.log(
        `Validated ${checksums.size} binaries, ${EXPECTED_CONTENT_ASSETS.length} content assets, and ${CHECKSUM_MANIFEST} in ${RELEASE_ASSET_DIRECTORY}`,
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );
