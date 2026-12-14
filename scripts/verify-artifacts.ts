import platforms from "@agentxm/cli-maintenance/platforms.json" with { type: "json" };
import * as ChildProcess from "effect/process/ChildProcess";
import { ChildProcessSpawner } from "effect/process/ChildProcessSpawner";
import * as Schema from "effect/Schema";
import { runScriptCommand } from "./command-output.js";
import { verifyPackageBinary } from "./verify-package-binary.js";
import { nativeTarget } from "./native-package.js";
import * as Path from "effect/Path";
import { sha256File } from "./sha256-file.js";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as FileSystem from "effect/FileSystem";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import {
  describeUndeclaredTypeDependency,
  findUndeclaredTypeDependencies,
  readBuiltDeclarationSubjects,
} from "./declared-type-dependencies.js";
import { packReleaseCohort } from "./release-packages.js";
import { readVersionFromJson } from "./release-identity.js";
import { captureReleaseCommand, releaseValidation, runReleaseCommand } from "./release-process.js";
import { ReleaseSnapshot, releaseSnapshotLayer } from "./release-runtime.js";

class ArtifactVerificationFailure extends Data.TaggedError("ArtifactVerificationFailure")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

const verification = Effect.gen(function* () {
  const { subjects, unbuilt } = yield* readBuiltDeclarationSubjects();
  if (unbuilt.length > 0 || subjects.length === 0) {
    return yield* new ArtifactVerificationFailure({
      message: `Every buildable project must be built before declaration verification. Missing: ${unbuilt.join(", ") || "all declaration subjects"}.`,
    });
  }
  const findings = findUndeclaredTypeDependencies(subjects);
  if (findings.length > 0) {
    return yield* new ArtifactVerificationFailure({
      message: findings.map(describeUndeclaredTypeDependency).join("\n"),
    });
  }

  const snapshot = yield* ReleaseSnapshot;
  const fs = yield* FileSystem.FileSystem;
  const cli = snapshot.packages.find((member) => member.name === "axm.sh");
  if (cli === undefined) {
    return yield* new ArtifactVerificationFailure({
      message: "axm.sh is not a member of the release cohort.",
    });
  }
  const source = yield* snapshot.read(cli.path);
  const version = yield* releaseValidation("Read release version", () =>
    readVersionFromJson(source, cli.path),
  );
  const directory = yield* fs.makeTempDirectory({ prefix: "axm-pack-verification-" });
  // Failed packs are diagnostic artifacts; successful runs remove their output.
  const path = yield* Path.Path;
  const host = platforms.find(
    ({ platform, arch }) => platform === process.platform && arch === process.arch,
  );
  if (!host) return yield* new ArtifactVerificationFailure({ message: "No binary for this host." });
  const binaryDirectory = path.resolve("apps/cli/dist/host-bin");
  const digest = yield* sha256File(fs, path.join(binaryDirectory, host.binaryName));
  const packed = yield* packReleaseCohort(version, directory, {
    scope: "host",
    directory: binaryDirectory,
    digests: new Map([[host.binaryName, digest]]),
  }).pipe(
    Effect.mapError(
      (cause) =>
        new ArtifactVerificationFailure({
          message: `Release pack verification failed; artifacts retained at ${directory}.`,
          cause,
        }),
    ),
  );
  // Exercise a real project pin with isolated dependencies. Other platforms
  // have no local tarball on this host and must never come from the registry.
  const project = path.join(directory, "consumer");
  yield* fs.makeDirectory(project);
  const overrides = Object.fromEntries(
    snapshot.packages.map((pkg) => {
      const native = nativeTarget(pkg.name);
      return [
        pkg.name,
        native && native.binaryName !== host.binaryName
          ? "-"
          : `file:../first/${pkg.tarballPrefix}${version}.tgz`,
      ];
    }),
  );
  yield* fs.writeFileString(
    path.join(project, "package.json"),
    JSON.stringify({
      name: "axm-install-verification",
      private: true,
      dependencies: {
        "axm.sh": `file:${path.relative(project, packed)}/${cli.tarballPrefix}${version}.tgz`,
      },
    }),
  );
  yield* fs.writeFileString(
    path.join(project, "pnpm-workspace.yaml"),
    JSON.stringify({ overrides }),
  );
  yield* runReleaseCommand(
    "pnpm",
    ["install", "--prefer-offline", "--ignore-scripts", "--no-frozen-lockfile"],
    { cwd: project },
  );
  yield* verifyPackageBinary(path.join(project, "node_modules", "axm.sh"), digest);
  const observed = yield* captureReleaseCommand("pnpm", ["exec", "axm", "--version"], {
    cwd: project,
  });
  if (observed !== version)
    return yield* new ArtifactVerificationFailure({
      message: "Installed project pin reported a different version.",
    });
  // A consumer of the JavaScript API can omit the CLI binaries. Reinstall
  // from the local lockfile without optional packages, completely offline.
  yield* fs.remove(path.join(project, "node_modules"), { recursive: true, force: true });
  yield* runReleaseCommand(
    "pnpm",
    ["install", "--offline", "--ignore-scripts", "--frozen-lockfile", "--no-optional"],
    { cwd: project },
  );
  yield* runReleaseCommand(
    "node",
    [
      "--input-type=module",
      "-e",
      'import { MachineOutputDocumentSchema } from "axm.sh/runtime"; if (!MachineOutputDocumentSchema) process.exitCode = 1;',
    ],
    { cwd: project },
  );
  const missing = yield* runScriptCommand(
    yield* ChildProcessSpawner,
    ChildProcess.make(
      "node",
      ["node_modules/axm.sh/dist/src/npm-launcher.js", "--version", "--json"],
      { cwd: project },
    ),
    64 * 1024,
  );
  if (
    missing.status._tag !== "Exited" ||
    missing.status.code !== 10 ||
    missing.stderr.trim() !== ""
  )
    return yield* new ArtifactVerificationFailure({
      message: "The packed launcher must refuse a missing native package with one machine error.",
    });
  yield* Schema.decodeUnknownEffect(
    Schema.fromJsonString(
      Schema.Struct({
        ok: Schema.Literal(false),
        code: Schema.Literal("internal"),
        title: Schema.String,
        detail: Schema.String,
      }),
    ),
  )(missing.stdout);
  yield* fs.remove(directory, { recursive: true, force: true });
  yield* Effect.log(
    `Verified workspace declaration dependencies and deterministic packed libraries, launcher and host platform package ${version}, publint package contracts, compiled executables and dependency references.`,
  );
});

NodeRuntime.runMain(
  verification.pipe(
    Effect.provide(releaseSnapshotLayer().pipe(Layer.provideMerge(NodeServices.layer))),
  ),
);
