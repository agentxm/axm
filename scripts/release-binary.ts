import platforms from "@agentxm/cli-maintenance/platforms.json" with { type: "json" };
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Layer from "effect/Layer";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import { sha256File } from "./sha256-file.js";
import {
  captureReleaseCommand,
  releaseValidation,
  ReleaseValidationFailed,
} from "./release-process.js";
import { readReleaseVersion, releaseSnapshotLayer } from "./release-runtime.js";

const producerRecord = Schema.fromJsonString(
  Schema.Struct({
    binary: Schema.String,
    commit: Schema.String,
    version: Schema.String,
    sha256: Schema.String,
  }),
);

/** Run on the actual target before uploading the finalized, smoke-tested bytes. */
export const recordReleaseBinary = Effect.fnUntraced(function* (version: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const host = platforms.find(
    ({ platform, arch }) => process.platform === platform && process.arch === arch,
  );
  if (!host)
    return yield* new ReleaseValidationFailed({
      operation: "Identify producer",
      cause: "Unsupported binary host.",
    });
  const binary = host.binaryName;
  const file = path.resolve("apps/cli/dist/bin", binary);
  const commit = yield* captureReleaseCommand("git", ["rev-parse", "HEAD"]);
  const observed = yield* captureReleaseCommand(file, ["--version"], {
    env: { AXM_NO_UPDATE_CHECK: "1", AXM_TELEMETRY: "0" },
    extendEnv: true,
  });
  yield* releaseValidation("Check compiled release version", () => {
    if (observed !== version) throw new Error(`Expected ${binary} to report ${version}.`);
  });
  const sha256 = yield* sha256File(fs, file);
  yield* fs.writeFileString(
    `${file}.json`,
    Schema.encodeSync(producerRecord)({ binary, commit, version, sha256 }),
  );
});

/** Require every package input to come from this same candidate and target. */
export const verifiedBinaryDigests = Effect.fnUntraced(function* (
  directory: string,
  version: string,
  commit: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const digests = new Map<string, string>();
  for (const { binaryName } of platforms) {
    const file = path.join(directory, binaryName);
    const observed = yield* Schema.decodeUnknownEffect(producerRecord)(
      yield* fs.readFileString(`${file}.json`),
    );
    const sha256 = yield* sha256File(fs, file);
    yield* releaseValidation("Check binary producer evidence", () => {
      if (
        observed.binary !== binaryName ||
        observed.version !== version ||
        observed.commit !== commit ||
        observed.sha256 !== sha256
      ) {
        throw new Error(`Producer mismatch for ${binaryName}@${version}.`);
      }
    });
    digests.set(binaryName, sha256);
  }
  return digests;
});

if (import.meta.main)
  NodeRuntime.runMain(
    readReleaseVersion.pipe(
      Effect.flatMap(recordReleaseBinary),
      Effect.provide(releaseSnapshotLayer().pipe(Layer.provideMerge(NodeServices.layer))),
    ),
  );
