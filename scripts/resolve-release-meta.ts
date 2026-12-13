import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Cause from "effect/Cause";
import * as Config from "effect/Config";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Schema from "effect/Schema";
import { runtimePinsFromMise } from "./ci-toolchain.js";
import { releaseVersionFromTag, requireFullSha } from "./release-identity.js";
import { releaseValidation } from "./release-process.js";
import { readReleaseVersion, releaseSnapshotLayer } from "./release-runtime.js";

const program = Effect.gen(function* () {
  const [tag, sha] = yield* Schema.decodeUnknownEffect(
    Schema.Tuple([Schema.String, Schema.String]),
  )(process.argv.slice(2));
  const version = yield* releaseValidation("Validate release tag", () =>
    releaseVersionFromTag(tag),
  );
  yield* releaseValidation("Validate expected release commit", () =>
    requireFullSha(sha, "Expected release commit"),
  );
  return yield* Effect.gen(function* () {
    const releaseVersion = yield* readReleaseVersion;
    yield* releaseValidation("Validate release package versions", () => {
      if (releaseVersion !== version)
        throw new Error(
          `Release package versions (${releaseVersion}) do not match release tag (${version}).`,
        );
    });
    // Recovery can verify an older candidate. Tool versions belong to the
    // trusted tooling checkout, while release identity belongs to the snapshot.
    const fs = yield* FileSystem.FileSystem;
    const mise = yield* fs.readFileString("mise.toml");
    const pins = yield* releaseValidation("Read verifier versions from mise.toml", () =>
      runtimePinsFromMise(mise),
    );
    const metadata = [
      `tag=${tag}`,
      `version=${version}`,
      `sha=${sha}`,
      `toolchain=${JSON.stringify(pins)}`,
    ].join("\n");
    const githubOutput = yield* Config.String("GITHUB_OUTPUT").pipe(Config.withDefault(""));
    if (githubOutput !== "") {
      yield* fs.writeFileString(githubOutput, `${metadata}\n`, { flag: "a" });
    }
    yield* Console.log(metadata);
  }).pipe(Effect.provide(releaseSnapshotLayer(sha)));
});

NodeRuntime.runMain(
  program.pipe(
    Effect.provide(NodeServices.layer),
    Effect.tapCause((cause) => Console.error(Cause.pretty(cause))),
  ),
  { disableErrorReporting: true },
);
