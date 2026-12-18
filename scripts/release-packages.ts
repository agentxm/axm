import platforms from "@agentxm/cli-maintenance/platforms.json" with { type: "json" };
import { nativeTarget, packNativePackage, validateNativePackage } from "./native-package.js";
import { verifiedBinaryDigests } from "./release-binary.js";
import * as Schema from "effect/Schema";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as semver from "semver";
import { publint } from "publint";
import { formatMessage } from "publint/utils";
import type { ReleasePackage } from "./release-cohort.js";
import { ReleaseSnapshot } from "./release-runtime.js";
import { requireFullSha } from "./release-identity.js";
import {
  captureReleaseCommand,
  releaseValidation,
  ReleaseValidationFailed,
  runReleaseCommand,
} from "./release-process.js";
import { contentIntegrity } from "./release-publication.js";
import { packCliPackage } from "./cli-package.js";
import { readProductionPackages } from "./production-packages.js";

const packedManifest = Schema.Struct({
  name: Schema.String,
  version: Schema.String,
  private: Schema.optional(Schema.Boolean),
  bin: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  dependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  optionalDependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
});
const bundledEffectManifest = Schema.Struct({
  name: Schema.String,
  version: Schema.String,
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const stampBootstrapManifest = (
  original: string,
  path: string,
  version: string,
  cohort: readonly ReleasePackage[],
): string => {
  const decoded: unknown = JSON.parse(original);
  if (!isRecord(decoded) || typeof decoded["version"] !== "string") {
    throw new Error(`Could not stamp version field in ${path}.`);
  }
  decoded["version"] = version;

  return stampBootstrapCohortReferences(JSON.stringify(decoded), version, cohort);
};

/** Pin bundled implementation packages' references to the preview cohort. */
export const stampBootstrapCohortReferences = (
  original: string,
  version: string,
  cohort: readonly ReleasePackage[],
): string => {
  const decoded: unknown = JSON.parse(original);
  if (!isRecord(decoded)) throw new Error("Could not stamp cohort references in package manifest.");

  for (const section of ["dependencies", "optionalDependencies", "peerDependencies"]) {
    const dependencies = decoded[section];
    if (!isRecord(dependencies)) continue;
    for (const pkg of cohort) {
      if (pkg.name in dependencies) dependencies[pkg.name] = version;
    }
  }

  return `${JSON.stringify(decoded, undefined, 2)}\n`;
};

/** Stamp the bundled official skill to the exact prerelease CLI version. */
export const stampBootstrapSkillDocument = (original: string, version: string): string => {
  const replaceOnce = (input: string, key: string): string => {
    const pattern = new RegExp(`^([ \\t]*)${key}:.*$`, "gm");
    const matches = [...input.matchAll(pattern)];
    if (matches.length !== 1) throw new Error(`Expected one ${key} in the AXM skill document.`);
    return input.replace(pattern, `$1${key}: "${version}"`);
  };
  return replaceOnce(replaceOnce(original, "axm.sh/cli-version"), "axm.sh/cli-version-range");
};

// The publisher can run at a different revision from the one it is publishing.
// Compare Git blob IDs so neither checkout filters nor trimmed command output
// can hide a change to the README bytes.
export const validateCliReadme = Effect.fnUntraced(function* (
  tarball: string,
  root: string,
  commit: string | undefined,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const entry = "package/README.md";
  const stage = yield* fs.makeTempDirectoryScoped({ prefix: "axm-readme-" });
  const listing = yield* captureReleaseCommand("tar", ["-tzf", tarball]);
  if (listing.split(/\r?\n/u).filter((file) => file === entry).length !== 1)
    return yield* new ReleaseValidationFailed({
      operation: "Validate axm.sh README",
      cause: `Expected exactly one ${entry} in ${tarball}.`,
    });
  yield* runReleaseCommand("tar", ["-xzf", tarball, "-C", stage, entry]);
  const file = path.join(stage, entry);
  if ((yield* fs.lstat(file)).type !== "File")
    return yield* new ReleaseValidationFailed({
      operation: "Validate axm.sh README",
      cause: `${entry} must be a regular file.`,
    });
  const blob = (file: string) =>
    captureReleaseCommand("git", ["hash-object", "--no-filters", "--", file], { cwd: root });
  const expected = yield* commit === undefined
    ? blob("README.md")
    : captureReleaseCommand("git", ["rev-parse", "--verify", `${commit}:README.md`], { cwd: root });
  if ((yield* blob(file)) !== expected)
    return yield* new ReleaseValidationFailed({
      operation: "Validate axm.sh README",
      cause: `${entry} differs from the root README.md at ${commit ?? "the working tree"}.`,
    });
}, Effect.scoped);

export const validatePack = Effect.fnUntraced(function* (
  tarball: string,
  name: string,
  version: string,
  digests?: ReadonlyMap<string, string>,
  commit?: string,
) {
  const { packages: cohort, root } = yield* ReleaseSnapshot;
  const fs = yield* FileSystem.FileSystem;
  const content = yield* captureReleaseCommand("tar", ["-xOf", tarball, "package/package.json"]);
  const manifest = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(packedManifest))(
    content,
  );
  yield* releaseValidation("Validate packed coordinate", () => {
    if (manifest.private) throw new Error(`Packed release package ${name} is marked private.`);
    if (manifest.name !== name || manifest.version !== version)
      throw new Error(`Packed coordinate differs for ${name}.`);
    if (
      name === "axm.sh" &&
      !/^\.?\/?dist\/src\/npm-launcher\.js$/u.test(manifest.bin?.["axm"] ?? "")
    )
      throw new Error("Packed CLI must expose its compiled bin.");
  });
  if (name === "axm.sh") {
    yield* validateCliReadme(tarball, root, commit);
    yield* releaseValidation("Validate CLI native dependencies", () => {
      for (const { packageName } of platforms) {
        if (
          manifest.optionalDependencies?.[packageName] !== version ||
          manifest.dependencies?.[packageName] !== undefined ||
          !cohort.some(({ name }) => name === packageName)
        )
          throw new Error(`The CLI must select exactly ${packageName}@${version}.`);
      }
    });
    for (const bundled of ["@effect/platform-node", "@effect/platform-node-shared"]) {
      yield* releaseValidation("Validate bundled Effect dependency", () => {
        if (manifest.dependencies?.[bundled] !== undefined)
          throw new Error(`Packed CLI must resolve ${bundled} from its tested bundle.`);
      });
      const embedded = yield* Schema.decodeUnknownEffect(
        Schema.fromJsonString(bundledEffectManifest),
      )(
        yield* captureReleaseCommand("tar", [
          "-xOf",
          tarball,
          `package/dist/node_modules/${bundled}/package.json`,
        ]),
      );
      yield* releaseValidation("Validate bundled Effect version", () => {
        if (embedded.name !== bundled || embedded.version !== manifest.dependencies?.["effect"])
          throw new Error(`Packed CLI has an incompatible bundled ${bundled} version.`);
      });
    }
  }
  yield* releaseValidation("Validate packed dependencies", () => {
    for (const [dependency, reference] of Object.entries({
      ...manifest.dependencies,
      ...manifest.optionalDependencies,
    })) {
      if (
        reference.startsWith("workspace:") ||
        reference.startsWith("file:") ||
        reference.startsWith("link:")
      )
        throw new Error(`Nonportable packed dependency: ${dependency}.`);
      const isCohortDependency = cohort.some((pkg) => pkg.name === dependency);
      if (isCohortDependency && !semver.satisfies(version, reference))
        throw new Error(`Packed cohort dependency mismatch: ${dependency}@${reference}.`);
      if (isCohortDependency && semver.prerelease(version) !== null && reference !== version)
        throw new Error(
          `Packed bootstrap cohort dependency must be exact: ${dependency}@${reference}.`,
        );
    }
  });
  const target = nativeTarget(name);
  if (target !== undefined) {
    yield* validateNativePackage(target, content, tarball, digests?.get(target.binaryName));
  }
  const bytes = yield* fs.readFile(tarball);
  // publint has no cancellation hook. It decompresses and lints this copied
  // buffer in memory; interruption stops waiting, but that work may continue.
  // This tarball path creates no files or subprocesses and no longer depends
  // on the scoped staging directory once the buffer has been supplied.
  const { messages, pkg } = yield* Effect.tryPromise({
    try: () =>
      publint({ pack: { tarball: Uint8Array.from(bytes).buffer }, strict: true, level: "error" }),
    catch: (cause) =>
      new ReleaseValidationFailed({
        operation: `Inspect packed package ${name}@${version}`,
        cause,
      }),
  });
  yield* releaseValidation("Validate packed package contract", () => {
    if (messages.length > 0)
      throw new Error(
        `Invalid packed package ${name}@${version}:\n${messages.map((message) => `${message.code}: ${formatMessage(message, pkg, { color: false }) ?? message.code}`).join("\n")}`,
      );
  });
});

export const packReleaseCohort = Effect.fnUntraced(function* (
  version: string,
  directory: string,
  binaries: {
    readonly directory: string;
    readonly digests: ReadonlyMap<string, string>;
  } & ({ readonly scope: "release"; readonly commit: string } | { readonly scope: "host" }),
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { packages: cohort, root } = yield* ReleaseSnapshot;
  const first = path.join(directory, "first");
  const second = path.join(directory, "second");
  yield* fs.makeDirectory(first);
  yield* fs.makeDirectory(second);
  const published = new Set(cohort.map(({ name }) => name));
  const internalPackages = (yield* readProductionPackages(root)).filter(
    ({ name }) => !published.has(name),
  );
  for (const pkg of cohort) {
    const target = nativeTarget(pkg.name);
    if (
      binaries.scope === "host" &&
      target !== undefined &&
      (target.platform !== process.platform || target.arch !== process.arch)
    )
      continue;
    const filename = `${pkg.tarballPrefix}${version}.tgz`;
    for (const destination of [first, second]) {
      if (target !== undefined) {
        yield* packNativePackage(
          target,
          path.join(root, pkg.path),
          path.join(binaries.directory, target.binaryName),
          path.join(root, "LICENSE"),
          destination,
        );
      } else if (pkg.name === "axm.sh") {
        yield* packCliPackage({ repository: root, destination, internalPackages });
      } else {
        yield* runReleaseCommand(
          "pnpm",
          ["--filter", pkg.name, "pack", "--pack-destination", destination],
          { cwd: root },
        );
      }
    }
    const tarball = path.join(first, filename);
    yield* validatePack(
      tarball,
      pkg.name,
      version,
      binaries.digests,
      binaries.scope === "release" ? binaries.commit : undefined,
    );
    const firstBytes = yield* fs.readFile(tarball);
    const secondBytes = yield* fs.readFile(path.join(second, filename));
    yield* releaseValidation("Validate deterministic release pack", () => {
      if (contentIntegrity(firstBytes) !== contentIntegrity(secondBytes))
        throw new Error(`Nondeterministic release pack: ${pkg.name}.`);
    });
  }
  return first;
});

const releaseCohortManifest = Schema.Struct({
  schemaVersion: Schema.Literal(1),
  commit: Schema.String,
  version: Schema.String,
  packages: Schema.Array(
    Schema.Struct({
      name: Schema.String,
      filename: Schema.String,
      integrity: Schema.String,
    }),
  ),
});

export type ReleaseCohortManifest = typeof releaseCohortManifest.Type;
export const RELEASE_COHORT_MANIFEST = "release-cohort.json";

export const produceReleaseCohort = Effect.fnUntraced(function* (
  version: string,
  commit: string,
  outputDirectory: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  yield* releaseValidation("Validate release commit", () =>
    requireFullSha(commit, "Release commit"),
  );
  yield* fs.makeDirectory(outputDirectory, { recursive: true });
  const staging = yield* fs.makeTempDirectoryScoped({
    directory: outputDirectory,
    prefix: ".pack-",
  });
  const directory = path.resolve("release-binaries");
  const digests = yield* verifiedBinaryDigests(directory, version, commit);
  const packed = yield* packReleaseCohort(version, staging, {
    directory,
    digests,
    scope: "release",
    commit,
  });
  const { packages: cohort } = yield* ReleaseSnapshot;
  const packages = yield* Effect.forEach(cohort, (pkg) =>
    Effect.gen(function* () {
      const filename = `${pkg.tarballPrefix}${version}.tgz`;
      const source = path.join(packed, filename);
      yield* fs.copyFile(source, path.join(outputDirectory, filename));
      return {
        name: pkg.name,
        filename,
        integrity: contentIntegrity(yield* fs.readFile(source)),
      };
    }),
  );
  const manifest = { schemaVersion: 1, commit, version, packages } as const;
  yield* fs.writeFileString(
    path.join(outputDirectory, RELEASE_COHORT_MANIFEST),
    `${JSON.stringify(manifest, undefined, 2)}\n`,
  );
  return digests;
}, Effect.scoped);

export const validateReleaseCohort = Effect.fnUntraced(function* (
  directory: string,
  version: string,
  commit: string,
  digests: ReadonlyMap<string, string>,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { packages: cohort } = yield* ReleaseSnapshot;
  const decoded = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Unknown))(
    yield* fs.readFileString(path.join(directory, RELEASE_COHORT_MANIFEST)),
  );
  const manifest = yield* releaseValidation("Validate release cohort manifest", () =>
    validateReleaseCohortManifest(decoded, version, commit, cohort),
  );
  for (const pkg of cohort) {
    const expectedFilename = `${pkg.tarballPrefix}${version}.tgz`;
    const entry = manifest.packages.find((candidate) => candidate.name === pkg.name);
    if (entry === undefined)
      return yield* new ReleaseValidationFailed({
        operation: "Validate release cohort",
        cause: `Release cohort is missing ${pkg.name}@${version}.`,
      });
    const tarball = path.join(directory, expectedFilename);
    const bytes = yield* fs.readFile(tarball);
    yield* releaseValidation("Validate cohort integrity", () => {
      if (contentIntegrity(bytes) !== entry.integrity)
        throw new Error(`Release cohort integrity mismatch: ${pkg.name}@${version}.`);
    });
    yield* validatePack(tarball, pkg.name, version, digests, commit);
  }
  return manifest;
});

export const validateReleaseCohortManifest = (
  value: unknown,
  version: string,
  commit: string,
  cohort: readonly ReleasePackage[],
): ReleaseCohortManifest => {
  const manifest = Schema.decodeUnknownSync(releaseCohortManifest)(value);
  if (manifest.version !== version) throw new Error("Release cohort version does not match tag.");
  if (manifest.commit !== commit) throw new Error("Release cohort commit does not match tag.");
  if (manifest.packages.length !== cohort.length) throw new Error("Release cohort is incomplete.");

  for (const pkg of cohort) {
    const expectedFilename = `${pkg.tarballPrefix}${version}.tgz`;
    const entries = manifest.packages.filter((entry) => entry.name === pkg.name);
    if (entries.length !== 1 || entries[0]?.filename !== expectedFilename)
      throw new Error(`Release cohort is missing ${pkg.name}@${version}.`);
  }
  return manifest;
};
