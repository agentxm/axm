import { opendir } from "node:fs/promises";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { valid } from "semver";

import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { isPackageKey } from "@agentxm/extension-model/unstable/sources/types";
import { MAX_ACQUIRED_TREE_ENTRIES } from "../acquisition/index.js";
import { CanonicalNativePath } from "../locations/index.js";
import { freezeWorkspaceValue } from "../workspace-state/index.js";
import {
  boundedPackageContent,
  PackageContentError,
  packageFailure,
  safePackageMember,
  type PackageContentAdapter,
  type PackageResources,
  type PackageObservation,
} from "./package-content.js";

const type = Schema.decodeUnknownSync(PackageTypeSchema)("npm");
const acceptsKey = (key: string) =>
  isPackageKey(key) &&
  /^(?:@[a-z0-9._~-]+\/)?[a-z0-9_~][a-z0-9._~-]*$/iu.test(key) &&
  key.split("/").every(safePackageMember);

const packageName = (name: string) => {
  const separator = name.indexOf("/");
  return separator < 0
    ? { name }
    : { namespace: name.slice(0, separator), name: name.slice(separator + 1) };
};

const manifestName = "package.json";
const isDependencyMap = Schema.is(Schema.Record(Schema.String, Schema.Unknown));
const section = Schema.optional(Schema.Unknown);
const projectSchema = Schema.Struct({
  dependencies: section,
  devDependencies: section,
  peerDependencies: section,
  optionalDependencies: section,
});
const installedSchema = Schema.Struct({
  name: Schema.String,
  version: Schema.String,
  $schema: Schema.optionalKey(Schema.Unknown),
  agentExtensions: Schema.optionalKey(Schema.Unknown),
});

const missingAwareStat = (fs: FileSystem.FileSystem, file: string) =>
  fs.lstat(file).pipe(
    Effect.catchIf(
      (error) => error.reason._tag === "NotFound",
      () => Effect.succeed(undefined),
    ),
  );

const localPath = (specifier: string) =>
  /^(?:(?:file|link):(.+)|workspace:(\..+))$/u
    .exec(specifier)
    ?.slice(1)
    .find((part) => part !== undefined);

const unsafeMember =
  /^(?:node_modules|\.npmrc|\.npm|\.yarnrc(?:\.yml)?|\.yarn|\.pnpm(?:-store)?|\.pnp\.cjs|\.git|\.svn|\.hg|\.axm|axm\.json|axm\.lock|agent_extensions)$/iu;
const unsafeRoot = /^(?:\.git|\.svn|\.hg|\.axm|agent_extensions)$/iu;
const unreadable = (path: string) =>
  packageFailure(path, "unreadable", "Could not read package resource");

// Effect's array-returning directory operation must allocate the entire listing. Open the
// host iterator only while it is consumed, so a failed budget check can stop enumeration.
const listMembers = (directory: string, relative: string) =>
  Stream.fromAsyncIterable(
    (async function* () {
      const children = await opendir(directory);
      for await (const child of children) yield child.name;
    })(),
    () => unreadable(relative),
  );

// A successful lstat on a folding volume does not establish the spelling a
// subsequent capture will retain. Reuse names listed in this open view only.
const exactEntries = (fs: FileSystem.FileSystem, path: Path.Path) => {
  const known = new Set<string>();
  let remaining = MAX_ACQUIRED_TREE_ENTRIES;
  const check = Effect.fnUntraced(function* (absolute: string, relative: string) {
    if (known.has(absolute)) return;
    const canonical = yield* CanonicalNativePath;
    const actual =
      canonical?.fileSystem === fs
        ? yield* canonical(absolute).pipe(Effect.mapError(() => unreadable(relative)))
        : undefined;
    const name = path.basename(absolute);
    if (actual !== undefined) {
      if (path.basename(actual) === name) known.add(absolute);
    } else {
      const parent = path.dirname(absolute);
      yield* listMembers(parent, relative).pipe(
        Stream.runForEachWhile((member) => {
          if (--remaining < 0)
            return Effect.fail(
              packageFailure(relative, "limit", "Package spelling check exceeded the entry limit"),
            );
          known.add(path.join(parent, member));
          return Effect.succeed(member !== name);
        }),
      );
    }
    if (!known.has(absolute))
      return yield* packageFailure(
        relative,
        "unsafe",
        "Use the exact spelling of the package entry",
      );
  });
  return { check, known };
};

/** Only the resolved installation root can be redirected. Every logical ancestor below it
 * must be an ordinary directory. Neither inspection nor reads follow payload links. */
const filesAt = (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  root: string,
  entries?: ReturnType<typeof exactEntries>,
): PackageResources => ({
  inspect: (relative) =>
    Effect.gen(function* () {
      let absolute = root;
      const segments = relative === "." ? [] : relative.split("/");
      for (const [index, name] of segments.entries()) {
        if (unsafeMember.test(name))
          return yield* packageFailure(
            relative,
            "unsafe",
            `Cannot retain ${name}. Select a dedicated extension directory.`,
          );
        absolute = path.join(absolute, name);
        const info = yield* missingAwareStat(fs, absolute).pipe(
          Effect.mapError(() => unreadable(relative)),
        );
        if (!info) return undefined;
        if (entries && (info.type === "Directory" || info.type === "File"))
          yield* entries.check(absolute, relative);
        if (info.type === "Directory") continue;
        if (index === segments.length - 1) {
          if (info.type === "File")
            return { kind: "file" as const, mode: info.mode & 0o777, size: Number(info.size) };
          if (info.type === "SymbolicLink") {
            const target = yield* fs
              .readLink(absolute)
              .pipe(Effect.mapError(() => unreadable(relative)));
            return {
              kind: "link" as const,
              target: target.replaceAll(path.sep, "/"),
            };
          }
        }
        return yield* packageFailure(
          relative,
          "unsafe",
          "Expected an ordinary package file or directory without redirected parents",
        );
      }
      return { kind: "directory" as const };
    }),
  list: (relative) => {
    const directory = path.join(root, relative);
    const members = listMembers(directory, relative);
    return entries
      ? members.pipe(
          Stream.tap((name) => Effect.sync(() => entries.known.add(path.join(directory, name)))),
        )
      : members;
  },
  read: (relative) =>
    fs
      .stream(path.join(root, relative), { chunkSize: 64 * 1024 })
      .pipe(Stream.mapError(() => unreadable(relative))),
});

const readManifest = <S extends Schema.Top>(
  resources: PackageResources,
  schema: S & { readonly DecodingServices: never },
) =>
  boundedPackageContent(resources)
    .readText(manifestName)
    .pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(schema))),
      Effect.catchTag("SchemaError", () =>
        Effect.fail(packageFailure(manifestName, "invalid", "Invalid npm metadata")),
      ),
    );

const resolveRoot = Effect.fnUntraced(function* (
  fs: FileSystem.FileSystem,
  path: Path.Path,
  projectDir: string,
  key: string,
  specifier: string,
) {
  let directory = path.resolve(projectDir);
  while (true) {
    if (path.basename(directory) !== "node_modules") {
      const installed = path.join(directory, "node_modules", key);
      // Even a dangling or invalid nearer installation shadows an ancestor.
      if (yield* missingAwareStat(fs, installed)) return yield* fs.realPath(installed);
    }
    const parent = path.dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  const local = localPath(specifier);
  if (local !== undefined) {
    const target = path.resolve(projectDir, local);
    if ((yield* missingAwareStat(fs, target))?.type === "Directory")
      return yield* fs.realPath(target);
  }
  return undefined;
});

const detect: PackageContentAdapter["detect"] = Effect.fn("packages.npm.detect")(function* (
  projectDir: string,
  key?: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const projectRoot = yield* fs.realPath(projectDir).pipe(Effect.mapError(() => unreadable(".")));
  const source = path.join(projectDir, manifestName);
  const project = filesAt(fs, path, projectRoot);
  if (!(yield* project.inspect(manifestName))) return [];
  const manifest = yield* readManifest(project, projectSchema);
  const malformed: string[] = [];
  const readSection = (name: keyof typeof manifest) => {
    const value = manifest[name];
    if (value === undefined) return undefined;
    if (!Array.isArray(value) && isDependencyMap(value)) return value;
    malformed.push(name);
    return undefined;
  };
  const optionalDependencies = readSection("optionalDependencies");
  const dependencies = {
    ...readSection("peerDependencies"),
    ...readSection("devDependencies"),
    ...readSection("dependencies"),
    ...optionalDependencies,
  };
  const entries =
    key === undefined
      ? Object.entries(dependencies)
      : Object.entries(dependencies).filter(([name]) => name === key);
  if (entries.length > MAX_ACQUIRED_TREE_ENTRIES)
    return yield* packageFailure(manifestName, "limit", "Too many direct npm dependencies");
  type Resolved = Extract<PackageObservation["resolution"], { state: "resolved" }>;
  const observed = new Map<
    string,
    { readonly name: string; readonly version: string; readonly resolution: Resolved }
  >();
  const observe = Effect.fnUntraced(function* (name: string, value: unknown, index: number) {
    const specifier = typeof value === "string" ? value : "";
    const declaration = { name: acceptsKey(name) ? name : "#" + index, specifier };
    const alias = /^npm:(@[^/]+\/[^@]+|[^@]+)(?:@.*)?$/u.exec(specifier)?.[1];
    const expected = alias ?? name;
    const unavailable = (reason?: string): PackageObservation => ({
      type,
      source,
      declaration,
      purl: { type, ...packageName(expected) },
      resolution: { state: "unavailable", ...(reason ? { reason } : {}) },
    });
    if (
      !acceptsKey(name) ||
      !acceptsKey(expected) ||
      !specifier ||
      (specifier.startsWith("npm:") && !alias)
    )
      return unavailable("Invalid npm dependency declaration");
    const location = yield* resolveRoot(fs, path, projectDir, name, specifier).pipe(Effect.result);
    if (location._tag === "Failure") return unavailable("Could not resolve installed npm package");
    const root = location.success;
    if (!root)
      return unavailable(
        Object.hasOwn(optionalDependencies ?? {}, name)
          ? undefined
          : "Direct npm dependency is not installed",
      );
    if (root === projectRoot || root.split(path.sep).some((part) => unsafeRoot.test(part)))
      return unavailable("The selected package is this project or a managed location");
    let installed = observed.get(root);
    if (!installed) {
      const resources = filesAt(fs, path, root);
      const metadata = yield* readManifest(resources, installedSchema).pipe(Effect.result);
      if (metadata._tag === "Failure") return unavailable(metadata.failure.detail);
      const record = metadata.success;
      if (
        !acceptsKey(record.name) ||
        !valid(record.version) ||
        record.version.trim() !== record.version
      )
        return unavailable("Invalid installed npm package identity");
      const captured = yield* Effect.try(() => freezeWorkspaceValue(record)).pipe(Effect.result);
      if (captured._tag === "Failure") return unavailable("Invalid nested npm metadata");
      installed = {
        name: record.name,
        version: record.version,
        resolution: {
          state: "resolved",
          metadata: captured.success,
          instance: root,
          fallbackName: packageName(record.name).name,
          open: Effect.sync(() =>
            boundedPackageContent(filesAt(fs, path, root, exactEntries(fs, path))),
          ),
        },
      };
      observed.set(root, installed);
    }
    if (expected !== installed.name && !/^(?:workspace|link|file):/u.test(specifier))
      return unavailable("Installed npm name disagrees with the direct dependency or alias");
    return {
      type,
      source,
      declaration,
      purl: { type, ...packageName(installed.name), version: installed.version },
      resolution: installed.resolution,
    };
  });
  const observations = yield* Effect.forEach(entries, ([name, value], index) =>
    observe(name, value, index),
  );
  if (key === undefined && malformed.length > 0)
    return yield* new PackageContentError({
      reason: "invalid",
      path: manifestName,
      detail: `Use a dependency map for ${malformed.join(", ")} in ${manifestName}.`,
      observations,
    });
  return observations;
});

export const npmPackageContent: PackageContentAdapter = { type, acceptsKey, detect };
