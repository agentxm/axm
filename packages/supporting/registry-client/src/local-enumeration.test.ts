import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import * as Ref from "effect/Ref";

import { createLocalRegistryClient } from "./local-client.js";
import { handle } from "./test-helpers.js";

const nameAt = (index: number) => `extension-${String(index).padStart(3, "0")}`;
const indexPath = (index: number) =>
  `/registry/extensions/@owner-0/skills/${nameAt(index)}/index.json`;
const indexJson = (owner: string, type: string, name: string, empty = false) =>
  JSON.stringify({
    owner,
    type,
    name,
    publisherBindingId: "hbnd_fixture",
    archival: null,
    deprecation: null,
    versions: empty
      ? []
      : [{ version: "1.0.0", published: "2025-01-01T00:00:00.000Z", integrity: "sha512-AAAA==" }],
  });

const makeRegistry = (owners = 1, names = 40) => {
  const directories = new Map<string, ReadonlyArray<string>>();
  const files = new Map<string, string>();
  const ownerNames = Array.from({ length: owners }, (_, index) => `@owner-${index}`);
  directories.set("/registry/extensions", ownerNames);
  for (const owner of ownerNames) {
    directories.set(`/registry/extensions/${owner}`, ["skills", "rules", "subagents"]);
    for (const [plural, type] of [
      ["skills", "skill"],
      ["rules", "rule"],
      ["subagents", "subagent"],
    ] as const) {
      const entries = Array.from({ length: names }, (_, index) => nameAt(index));
      directories.set(`/registry/extensions/${owner}/${plural}`, entries);
      for (const name of entries) {
        files.set(
          `/registry/extensions/${owner}/${plural}/${name}/index.json`,
          indexJson(owner, type, name),
        );
      }
    }
  }
  const fs = FileSystem.makeNoop({
    readDirectory: (location) => Effect.succeed([...(directories.get(location) ?? [])]),
    exists: (location) => Effect.succeed(files.has(location) || directories.has(location)),
    readFileString: (location) => {
      const content = files.get(location);
      return content === undefined
        ? Effect.fail(
            PlatformError.systemError({
              _tag: "NotFound",
              module: "FileSystem",
              method: "readFileString",
              pathOrDescriptor: location,
            }),
          )
        : Effect.succeed(content);
    },
  });
  return { fs, files, directories };
};

const selection = {
  owner: handle("@owner-0"),
  names: [],
  types: ["skill"],
  limit: Option.none(),
  offset: 0,
} as const;

describe("local registry enumeration", () => {
  it.effect("bounds the entire wildcard enumeration rather than each nesting level", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const fixture = makeRegistry(8, 32);
      const metrics = yield* Ref.make({ active: 0, peak: 0 });
      const observe = <A, E>(operation: Effect.Effect<A, E>) =>
        Effect.acquireUseRelease(
          Ref.update(metrics, (state) => ({
            active: state.active + 1,
            peak: Math.max(state.peak, state.active + 1),
          })),
          () => Effect.yieldNow.pipe(Effect.andThen(operation)),
          () => Ref.update(metrics, (state) => ({ ...state, active: state.active - 1 })),
        );
      const fs: FileSystem.FileSystem = {
        ...fixture.fs,
        readDirectory: (location) => observe(fixture.fs.readDirectory(location)),
        exists: (location) => observe(fixture.fs.exists(location)),
        readFileString: (location) => observe(fixture.fs.readFileString(location)),
      };
      const result = yield* createLocalRegistryClient("/registry", fs, path).getExtensionsByScope({
        ...selection,
        owner: "*",
        types: ["skill", "rule", "subagent"],
      });
      const observed = yield* Ref.get(metrics);
      expect(result.total).toBe(768);
      expect(observed.active).toBe(0);
      expect(observed.peak).toBe(20);
    }).pipe(Effect.provide(Path.layer)),
  );

  it.effect("keeps wildcard owner/type/name order and skips absent or empty indexes", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const fixture = makeRegistry(2, 3);
      fixture.files.delete(indexPath(0));
      fixture.files.set(indexPath(1), indexJson("@owner-0", "skill", nameAt(1), true));
      const client = createLocalRegistryClient("/registry", fixture.fs, path);
      const all = yield* client.getExtensionsByScope({ ...selection, owner: "*", types: [] });
      expect(all.total).toBe(16);
      expect(all.extensions.map((entry) => `${entry.owner}/${entry.type}/${entry.name}`)).toEqual(
        ["@owner-0", "@owner-1"]
          .flatMap((owner) =>
            ["skill", "rule", "subagent"].flatMap((type) =>
              [nameAt(0), nameAt(1), nameAt(2)].map((name) => `${owner}/${type}/${name}`),
            ),
          )
          .slice(2),
      );
      const page = yield* client.getExtensionsByScope({
        ...selection,
        owner: "*",
        types: [],
        offset: 7,
        limit: Option.some(5),
      });
      expect(page.total).toBe(16);
      expect(page.extensions).toEqual(all.extensions.slice(7, 12));
    }).pipe(Effect.provide(Path.layer)),
  );

  it.effect("reports an index read failure instead of a partial catalog", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const fixture = makeRegistry();
      const denied = PlatformError.systemError({
        _tag: "PermissionDenied",
        module: "FileSystem",
        method: "readFileString",
        pathOrDescriptor: indexPath(0),
        description: "fixture permission denied",
      });
      const fs: FileSystem.FileSystem = {
        ...fixture.fs,
        readFileString: (location) =>
          location === indexPath(0) ? Effect.fail(denied) : fixture.fs.readFileString(location),
      };
      const failure = yield* createLocalRegistryClient("/registry", fs, path)
        .getExtensionsByScope(selection)
        .pipe(Effect.flip);
      expect(failure).toMatchObject({
        _tag: "RegistryOperationFailed",
        category: "internal",
        cause: denied,
      });
    }).pipe(Effect.provide(Path.layer)),
  );
});
