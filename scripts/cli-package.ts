import { createRequire } from "node:module";

import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as ChildProcess from "effect/process/ChildProcess";
import { ChildProcessSpawner } from "effect/process/ChildProcessSpawner";
import * as semver from "semver";

const manifestFields = Schema.Struct({
  name: Schema.String,
  version: Schema.String,
  files: Schema.optional(Schema.Array(Schema.String)),
  dependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  optionalDependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
  peerDependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
});
const manifestJson = Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown));

export class CliPackageError extends Data.TaggedError("CliPackageError")<{
  readonly message: string;
}> {}

const compatibleExactReference = (left: string, right: string): string | undefined => {
  const leftVersion = semver.valid(left);
  if (leftVersion !== null && semver.satisfies(leftVersion, right, { includePrerelease: true })) {
    return left;
  }
  const rightVersion = semver.valid(right);
  if (rightVersion !== null && semver.satisfies(rightVersion, left, { includePrerelease: true })) {
    return right;
  }
  return undefined;
};

/**
 * A bundled implementation resolves every runtime dependency from the CLI
 * package root. Keeping dependency declarations on the nested manifest makes
 * npm treat those dependencies as bundled too, even though pnpm packed only
 * the implementation package, and npm consequently installs empty nested
 * dependency directories.
 */
const composeBundledPackageManifest = (
  manifest: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> => {
  const {
    dependencies: _dependencies,
    optionalDependencies: _optionalDependencies,
    peerDependencies: _peerDependencies,
    ...bundled
  } = manifest;
  return bundled;
};

/** Ship private compiled packages intact while exposing only registry-resolvable dependencies. */
export const composeCliManifest = (
  cli: Readonly<Record<string, unknown>>,
  internal: ReadonlyArray<Readonly<Record<string, unknown>>>,
) =>
  Effect.gen(function* () {
    const root = yield* Schema.decodeUnknownEffect(manifestFields)(cli);
    const packages = yield* Effect.forEach(internal, (manifest) =>
      Schema.decodeUnknownEffect(manifestFields)(manifest),
    );
    const names = new Set(packages.map(({ name }) => name));
    const required = new Map(
      Object.entries(root.dependencies ?? {}).filter(([name]) => !names.has(name)),
    );
    const optional = new Map(
      Object.entries(root.optionalDependencies ?? {}).filter(([name]) => !names.has(name)),
    );
    for (const pkg of packages) {
      for (const [field, entries] of [
        ["dependencies", pkg.dependencies],
        ["peerDependencies", pkg.peerDependencies],
        ["optionalDependencies", pkg.optionalDependencies],
      ] as const) {
        for (const [name, reference] of Object.entries(entries ?? {})) {
          if (names.has(name)) continue;
          const previous = required.get(name) ?? optional.get(name);
          let resolved = reference;
          if (previous !== undefined && previous !== reference) {
            const compatible = compatibleExactReference(previous, reference);
            if (compatible === undefined) {
              return yield* new CliPackageError({
                message: `CLI dependency ${name} has conflicting references ${previous} and ${reference}.`,
              });
            }
            resolved = compatible;
          }
          if (field === "optionalDependencies" && !required.has(name)) {
            optional.set(name, resolved);
          } else {
            required.set(name, resolved);
            optional.delete(name);
          }
        }
      }
    }
    return {
      ...cli,
      // Only the composed tarball has a complete, installable public dependency graph.
      private: false,
      files: [...new Set([...(root.files ?? []), "dist/node_modules/"])],
      dependencies: Object.fromEntries([...required].sort(([a], [b]) => a.localeCompare(b, "en"))),
      optionalDependencies: Object.fromEntries(
        [...optional].sort(([a], [b]) => a.localeCompare(b, "en")),
      ),
    };
  });

/** Called only by the canonical cohort packer, after the declared builds finish. */
export const packCliPackage = (options: {
  readonly repository: string;
  readonly destination: string;
  readonly internalPackages: ReadonlyArray<{ readonly name: string; readonly directory: string }>;
}) =>
  Effect.scoped(
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const processes = yield* ChildProcessSpawner;
      // Outside the source workspace: packlist must not find and bundle its external dependencies.
      const staging = yield* fs.makeTempDirectoryScoped({ prefix: "axm-cli-package-" });
      const packageRoot = path.join(staging, "package");
      yield* fs.makeDirectory(packageRoot);
      const readManifest = (file: string) =>
        fs.readFileString(file).pipe(Effect.flatMap(Schema.decodeUnknownEffect(manifestJson)));
      const execute = (cwd: string, command: string, args: ReadonlyArray<string>) =>
        Effect.gen(function* () {
          const child = yield* processes.spawn(
            ChildProcess.make(command, args, {
              cwd,
              stdin: "ignore",
              stdout: "ignore",
              stderr: "inherit",
              forceKillAfter: "1 second",
            }),
          );
          const status = yield* child.exitStatus;
          if (status._tag === "Signaled" || status.code !== 0) {
            const reason = status._tag === "Signaled" ? status.signal : `exit ${status.code}`;
            return yield* new CliPackageError({
              message: `CLI packaging failed: ${command} ${args.join(" ")} (${reason}).`,
            });
          }
        }).pipe(Effect.scoped);
      const unpack = (tarball: string, destination: string) =>
        execute(staging, "tar", ["-xzf", tarball, "--strip-components=1", "-C", destination]);
      const packWorkspace = (name: string, directory: string) =>
        Effect.gen(function* () {
          const source = yield* readManifest(
            path.join(options.repository, directory, "package.json"),
          );
          const manifest = yield* Schema.decodeUnknownEffect(manifestFields)(source);
          yield* execute(options.repository, "pnpm", [
            "--filter",
            name,
            "pack",
            "--pack-destination",
            staging,
          ]);
          return path.join(
            staging,
            `${name.replace(/^@/u, "").replace(/\//gu, "-")}-${manifest.version}.tgz`,
          );
        });
      const cliTarball = yield* packWorkspace("axm.sh", "apps/cli");
      yield* unpack(cliTarball, packageRoot);
      yield* fs.copyFile(
        path.join(options.repository, "README.md"),
        path.join(packageRoot, "README.md"),
      );
      const cli = yield* readManifest(path.join(packageRoot, "package.json"));
      // Pack sequentially: pnpm owns shared workspace metadata and each pack consumes built output.
      const internal = yield* Effect.forEach(options.internalPackages, (pkg) =>
        Effect.gen(function* () {
          const tarball = yield* packWorkspace(pkg.name, pkg.directory);
          // Node resolves this from dist/src without npm exposing private packages as
          // registry dependencies. Yarn Classic otherwise fetches bundled dependencies.
          const directory = path.join(packageRoot, "dist", "node_modules", pkg.name);
          yield* fs.makeDirectory(directory, { recursive: true });
          yield* unpack(tarball, directory);
          const manifestPath = path.join(directory, "package.json");
          const manifest = yield* readManifest(manifestPath);
          yield* fs.writeFileString(
            manifestPath,
            `${JSON.stringify(composeBundledPackageManifest(manifest), null, 2)}\n`,
          );
          return manifest;
        }),
      );
      // platform-node declares redis as a required peer for its NodeRedis
      // module, which the CLI never loads. Bundling platform-node with the
      // platform-node-shared release it pins, and dropping their peers, keeps
      // redis and its native dependencies out of consumer installs.
      const resolvePackage = (from: string, name: string) =>
        Effect.try({
          try: () =>
            path.dirname(
              createRequire(path.join(from, "package.json")).resolve(`${name}/package.json`),
            ),
          catch: (cause) =>
            new CliPackageError({
              message: `Cannot resolve bundled CLI dependency ${name}: ${String(cause)}`,
            }),
        }).pipe(Effect.flatMap((directory) => fs.realPath(directory)));
      const platformNode = yield* resolvePackage(
        path.join(options.repository, "apps", "cli"),
        "@effect/platform-node",
      );
      const platformNodeShared = yield* resolvePackage(
        platformNode,
        "@effect/platform-node-shared",
      );
      const cliManifest = yield* Schema.decodeUnknownEffect(manifestFields)(cli);
      const effectPackages = yield* Effect.forEach([platformNode, platformNodeShared], (source) =>
        Effect.gen(function* () {
          const manifest = yield* readManifest(path.join(source, "package.json"));
          const decoded = yield* Schema.decodeUnknownEffect(manifestFields)(manifest);
          if (cliManifest.dependencies?.["effect"] !== decoded.version) {
            return yield* new CliPackageError({
              message: `Bundled CLI dependency ${decoded.name} must match the CLI's exact effect version.`,
            });
          }
          const directory = path.join(packageRoot, "dist", "node_modules", decoded.name);
          yield* fs.makeDirectory(path.dirname(directory), { recursive: true });
          yield* fs.copy(source, directory);
          yield* fs.writeFileString(
            path.join(directory, "package.json"),
            `${JSON.stringify(composeBundledPackageManifest(manifest), null, 2)}\n`,
          );
          // Compose only the bundled packages' runtime dependencies, not their peers.
          return { ...manifest, peerDependencies: {} };
        }),
      );
      const composed = yield* composeCliManifest(cli, [...internal, ...effectPackages]);
      yield* fs.writeFileString(
        path.join(packageRoot, "package.json"),
        `${JSON.stringify(composed, null, 2)}\n`,
      );
      yield* execute(packageRoot, "pnpm", [
        "pack",
        "--pack-destination",
        path.resolve(options.repository, options.destination),
      ]);
    }),
  );
