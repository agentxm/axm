import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { LOCKFILE_VERSION } from "../desired/lockfile/schema.js";
import {
  CanonicalNativePath,
  NativeResolutionRoot,
  selectExistingWorkspaceRoot,
} from "../../locations/index.js";
import { makeWorkspaceLocation, resolveWorkspaceRoot } from "./location.js";

describe("workspace location construction", () => {
  it.effect(
    "the selected working directory supplies its spelling only to the same root and filesystem authority",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const temp = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const first = decodeAbsolutePathSync(path.join(temp, "first"));
        const second = decodeAbsolutePathSync(path.join(temp, "second"));
        const selected = path.join(temp, "selected");
        yield* fs.makeDirectory(first);
        yield* fs.makeDirectory(second);
        yield* fs.symlink(first, selected);
        const calls: string[] = [];
        const recording = {
          ...fs,
          realPath: (name: string) =>
            Effect.sync(() => calls.push(name)).pipe(Effect.andThen(fs.realPath(name))),
        };
        const spelling = (name: string) => Effect.succeed(name);
        yield* Effect.gen(function* () {
          const execution = yield* selectExistingWorkspaceRoot(selected);
          expect(execution.path).toBe(first);
          expect(calls).toEqual([selected]);
          yield* execution.provide(
            Effect.gen(function* () {
              expect(yield* resolveWorkspaceRoot(execution.path)).toBe(first);
              expect(calls).toEqual([selected]);
              expect(yield* resolveWorkspaceRoot(second)).toBe(second);
              expect(calls).toEqual([selected, second]);
              expect(
                yield* resolveWorkspaceRoot(first).pipe(
                  Effect.provideService(FileSystem.FileSystem, { ...recording }),
                ),
              ).toBe(first);
              expect(
                yield* resolveWorkspaceRoot(first).pipe(
                  Effect.provideService(CanonicalNativePath, (name) => Effect.succeed(name)),
                ),
              ).toBe(first);
              expect(
                yield* resolveWorkspaceRoot(first).pipe(
                  Effect.provideService(NativeResolutionRoot, temp),
                ),
              ).toBe(first);
              expect(calls.filter((name) => name === first)).toHaveLength(3);
            }),
          );
          yield* fs.remove(selected);
          yield* fs.symlink(second, selected);
          expect((yield* selectExistingWorkspaceRoot(selected)).path).toBe(second);
        }).pipe(
          Effect.provideService(CanonicalNativePath, spelling),
          Effect.provideService(FileSystem.FileSystem, recording),
        );
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("refuses a newer lockfile when first use supplies settings", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const temp = yield* fs.realPath(
        yield* fs.makeTempDirectoryScoped({ prefix: "axm-location-" }),
      );
      const projectRoot = path.join(temp, "project");
      const home = path.join(temp, "home");
      yield* fs.makeDirectory(projectRoot, { recursive: true });
      yield* fs.writeFileString(
        path.join(projectRoot, "axm.lock"),
        `version = ${LOCKFILE_VERSION + 1}\n`,
      );

      const failure = yield* makeWorkspaceLocation({
        initialSettings: { agents: ["claude-code"] },
        scope: "project",
        projectRoot: decodeAbsolutePathSync(projectRoot),
      }).pipe(
        Effect.provide(
          ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home } })),
        ),
        Effect.flip,
      );

      expect(failure).toMatchObject({ _tag: "LockfileVersionUnsupported" });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});

it.effect(
  "user location validates both settings documents and performs no project package discovery",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const project = decodeAbsolutePathSync(path.join(root, "project"));
      const home = path.join(root, "home");
      const packages = path.join(project, "skills");
      yield* fs.makeDirectory(packages, { recursive: true });
      yield* fs.makeDirectory(path.join(home, ".axm", "workspace"), { recursive: true });
      yield* fs.symlink(home, path.join(packages, "foreign"));
      yield* fs.writeFileString(path.join(project, "axm.json"), '{"owner":"@project"}');
      yield* fs.writeFileString(
        path.join(home, ".axm", "workspace", "axm.json"),
        '{"owner":"@user"}',
      );
      const listings: string[] = [];
      const docs: string[] = [];
      const measured = FileSystem.make({
        ...fs,
        readDirectory: (dir, options) =>
          Effect.suspend(() => {
            if (dir.startsWith(project + path.sep)) listings.push(dir);
            return fs.readDirectory(dir, options);
          }),
        readFile: (file) =>
          Effect.suspend(() => {
            if (path.basename(file) === "axm.json") docs.push(file);
            return fs.readFile(file);
          }),
      });
      const locate = (scope: "project" | "user") =>
        makeWorkspaceLocation({ scope, projectRoot: project }).pipe(
          Effect.provideService(FileSystem.FileSystem, measured),
          Effect.provide(
            ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home } })),
          ),
        );
      expect((yield* locate("user")).settingsPath).toBe(
        path.join(home, ".axm", "workspace", "axm.json"),
      );
      expect(listings).toEqual([]);
      expect(docs.sort()).toEqual(
        [path.join(project, "axm.json"), path.join(home, ".axm", "workspace", "axm.json")].sort(),
      );
      const rejected = yield* locate("project").pipe(Effect.flip);
      expect(rejected).toMatchObject({
        _tag: "WorkspaceLayoutError",
        detail: expect.stringContaining("direct package directories cannot be symlinks"),
      });
      expect(listings).toEqual([packages]);
      yield* fs.writeFileString(path.join(project, "axm.json"), "{wrong");
      expect(yield* locate("user").pipe(Effect.flip)).toMatchObject({ _tag: "SettingsParseError" });
      expect(listings).toEqual([packages]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
