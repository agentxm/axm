import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Layer from "effect/Layer";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { requireFullSha } from "./release-identity.js";
import { recordReleaseBinary } from "./release-binary.js";
import {
  produceReleaseCohort,
  validateReleaseCohort,
  stampBootstrapCohortReferences,
  stampBootstrapManifest,
  stampBootstrapSkillDocument,
} from "./release-packages.js";
import { withReleaseFileSnapshots } from "./release-package-staging.js";
import { readProductionPackages } from "./production-packages.js";
import { derivePreviewVersion } from "./release-preview-version.js";
import {
  AXM_SKILL_DOCUMENT_PATH,
  AXM_SKILL_GENERATED_PATH,
  AXM_SKILL_MANIFEST_PATH,
} from "./release-skill-compatibility.js";
import {
  captureReleaseCommand,
  RELEASE_NX_ENV,
  releaseValidation,
  runReleaseCommand,
} from "./release-process.js";
import { ReleaseSnapshot, releaseSnapshotLayer, readReleaseVersion } from "./release-runtime.js";

const generatedReference = "apps/cli/site-content/__generated__/cli-reference/cli-reference.json";

// Both producer stages work in disposable checkouts, without publication credentials.
const produce = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { packages: cohortPackages, root } = yield* ReleaseSnapshot;
  const [stage, sourceSha, run] = yield* Schema.decodeUnknownEffect(
    Schema.Tuple([Schema.Literals(["binary", "cohort"]), Schema.String, Schema.String]),
  )(process.argv.slice(2));
  const head = yield* captureReleaseCommand("git", ["rev-parse", "HEAD"]);
  const base = yield* readReleaseVersion;
  const version = yield* releaseValidation("Resolve preview candidate", () => {
    requireFullSha(sourceSha, "Preview source");
    if (head !== sourceSha) throw new Error("Preview source differs from the checkout.");
    return derivePreviewVersion({ base, sequence: Number(run), shortSha: sourceSha.slice(0, 12) });
  });
  const internalManifestPaths = (yield* readProductionPackages(root))
    .filter(({ name }) => !cohortPackages.some((pkg) => pkg.name === name))
    .map(({ directory }) => path.join(directory, "package.json"));
  yield* withReleaseFileSnapshots(
    [
      ...cohortPackages.map((pkg) => pkg.path),
      ...internalManifestPaths,
      AXM_SKILL_MANIFEST_PATH,
      AXM_SKILL_DOCUMENT_PATH,
      AXM_SKILL_GENERATED_PATH,
      generatedReference,
    ],
    (snapshots) =>
      Effect.gen(function* () {
        for (const snapshot of snapshots) {
          if (snapshot.path === AXM_SKILL_GENERATED_PATH || snapshot.path === generatedReference)
            continue;
          const stamped = yield* releaseValidation("Stamp preview source", () =>
            snapshot.path === AXM_SKILL_DOCUMENT_PATH
              ? stampBootstrapSkillDocument(snapshot.text(), version)
              : internalManifestPaths.includes(snapshot.path)
                ? stampBootstrapCohortReferences(snapshot.text(), version, cohortPackages)
                : stampBootstrapManifest(snapshot.text(), snapshot.path, version, cohortPackages),
          );
          // Finish each small write before an interruption can start restoring the originals.
          yield* Effect.uninterruptible(fs.writeFileString(snapshot.path, stamped));
        }
        if (stage === "binary") {
          yield* runReleaseCommand(
            "pnpm",
            ["exec", "nx", "run", "cli-e2e:binary-smoke", "--outputStyle=static"],
            { env: RELEASE_NX_ENV, extendEnv: true },
          );
          yield* recordReleaseBinary(version);
          return;
        }
        yield* runReleaseCommand(
          "pnpm",
          [
            "exec",
            "nx",
            "run-many",
            "-t",
            "build",
            "--projects",
            "tag:release:cli",
            "--outputStyle=static",
          ],
          { env: RELEASE_NX_ENV, extendEnv: true },
        );
        const digests = yield* produceReleaseCohort(version, sourceSha, "release-npm");
        yield* validateReleaseCohort("release-npm", version, sourceSha, digests);
      }),
  );
});
NodeRuntime.runMain(
  produce.pipe(Effect.provide(releaseSnapshotLayer().pipe(Layer.provideMerge(NodeServices.layer)))),
);
