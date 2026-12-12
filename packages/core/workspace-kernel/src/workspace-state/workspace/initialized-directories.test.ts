import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Option from "effect/Option";
import { workspaceScopeModel } from "./location.js";
import { ReadableFileVersions } from "../../locations/index.js";
import { NativePlatformTest, NativeReadableFileVersionsTest } from "../../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { WorkspaceStateTest } from "../testing.js";
import { SettingsReader } from "./settings-reader.js";
import { workspaceQuery, verifyWorkspaceRead } from "./workspace-operations.js";

for (const scenario of ["confirmed", "changed", "unsupported", "verification"] as const)
  it.effect(
    "the first workspace reader checks its authored directory membership: " + scenario,
    () =>
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
        const authored = path.join(root, "packs");
        yield* host.makeDirectory(path.join(authored, "one"), { recursive: true });
        let reads = 0;
        const counted = FileSystem.make({
          ...host,
          readDirectory: (target, options) =>
            host.readDirectory(target, options).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (target === authored) ++reads;
                }),
              ),
            ),
        });
        const state = WorkspaceStateTest({
          scope: "project",
          projectRoot: decodeAbsolutePathSync(root),
          allowUninitialized: true,
        }).pipe(
          Layer.provide(WorkspaceFileWriteLocksLive),
          Layer.provide(
            ConfigProvider.layer(
              ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
            ),
          ),
        );
        const readNames = Effect.flatMap(FileSystem.FileSystem, (fs) => fs.readDirectory(authored));
        const program = Effect.gen(function* () {
          expect(reads).toBe(1);
          if (scenario === "changed") yield* host.makeDirectory(path.join(authored, "two"));
          const results = yield* (
            scenario === "verification" ? verifyWorkspaceRead : workspaceQuery
          )(Effect.all([readNames, readNames], { concurrency: 2 }));
          expect(results[0]?.slice().sort()).toEqual(
            scenario === "changed" ? ["one", "two"] : ["one"],
          );
          expect(results[0]).toEqual(results[1]);
          const versions = yield* ReadableFileVersions;
          const supported = yield* (
            versions?.directoryVersion?.(authored) ?? Effect.succeed(undefined)
          );
          expect(reads).toBe(scenario === "confirmed" && supported !== undefined ? 1 : 2);
          yield* host.makeDirectory(path.join(authored, "three"));
          expect(yield* workspaceQuery(readNames)).toContain("three");
          expect(reads).toBe(scenario === "confirmed" && supported !== undefined ? 2 : 3);
        }).pipe(Effect.provide(state));
        yield* (
          scenario === "unsupported"
            ? program.pipe(
                Effect.provideService(ReadableFileVersions, {
                  fileSystem: counted,
                  version: () => Effect.succeed(undefined),
                }),
              )
            : program.pipe(Effect.provide(NativeReadableFileVersionsTest))
        ).pipe(Effect.provideService(FileSystem.FileSystem, counted));
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

for (const mode of ["still missing", "appeared", "unsupported"] as const)
  it.effect("the first workspace reader rechecks initially missing settings: " + mode, () =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const settings = path.join(root, "axm.json");
      let reads = 0;
      const counted = FileSystem.make({
        ...host,
        readFile: (file) =>
          Effect.suspend(() => {
            if (file === settings) reads++;
            return host.readFile(file);
          }),
      });
      const state = WorkspaceStateTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(root),
        allowUninitialized: true,
      }).pipe(
        Layer.provide(WorkspaceFileWriteLocksLive),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
          ),
        ),
      );
      const program = Effect.gen(function* () {
        const reader = yield* SettingsReader;
        expect(reads).toBe(mode === "unsupported" ? 1 : 0);
        if (mode === "appeared")
          yield* host.writeFileString(settings, JSON.stringify({ owner: "@new" }));
        const pair = yield* workspaceQuery(
          Effect.all([reader.settings, reader.settings], { concurrency: 2 }),
        );
        expect(pair[0].owner).toBe(mode === "appeared" ? "@new" : undefined);
        expect(pair[0]).toEqual(pair[1]);
        expect(reads).toBe(mode === "unsupported" ? 2 : mode === "appeared" ? 1 : 0);
      }).pipe(Effect.provide(state));
      yield* (
        mode === "unsupported"
          ? program.pipe(
              Effect.provideService(ReadableFileVersions, {
                fileSystem: counted,
                version: () => Effect.succeed(undefined),
              }),
            )
          : program.pipe(Effect.provide(NativeReadableFileVersionsTest))
      ).pipe(Effect.provideService(FileSystem.FileSystem, counted));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

it.effect.each(["unchanged", "added-link", "unsupported"] as const)(
  "layout confirms initially absent direct authored roots through their parent: %s",
  (scenario) =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const skills = path.join(root, "skills");
      const rules = path.join(root, "rules");
      const inspected: string[] = [];
      const counted = FileSystem.make({
        ...host,
        lstat: (file) =>
          Effect.suspend(() => {
            if (file === skills || file === rules) inspected.push(file);
            return host.lstat(file);
          }),
      });
      const state = WorkspaceStateTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(root),
        allowUninitialized: true,
      }).pipe(
        Layer.provide(WorkspaceFileWriteLocksLive),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
          ),
        ),
      );
      const read = (file: string) =>
        Effect.flatMap(FileSystem.FileSystem, (fs) =>
          fs.lstat(file).pipe(
            Effect.map((entry) => entry.type),
            Effect.catch((error) => Effect.succeed(error.reason._tag)),
          ),
        );
      const program = Effect.gen(function* () {
        expect(inspected.sort()).toEqual([rules, skills].sort());
        inspected.length = 0;
        const supported = yield* (
          (yield* ReadableFileVersions)?.directoryVersion?.(root) ?? Effect.succeed(undefined)
        );
        if (scenario === "unsupported") expect(supported).toBeUndefined();
        if (scenario === "added-link") {
          yield* host.symlink(root, skills);
          // Give the link and subsequent mkdir distinct parent versions even
          // when both changes land in the same filesystem clock tick.
          yield* host.utimes(root, new Date(0), new Date(0));
        }
        const answers = yield* workspaceQuery(
          Effect.all([read(skills), read(rules), read(skills)], { concurrency: 3 }),
        );
        const expected = scenario === "added-link" ? "SymbolicLink" : "NotFound";
        expect(answers).toEqual([expected, "NotFound", expected]);
        expect(inspected.length).toBe(scenario === "unchanged" && supported !== undefined ? 0 : 2);
        const beforeVerification = inspected.length;
        expect(yield* verifyWorkspaceRead(read(rules))).toBe("NotFound");
        if (supported !== undefined) expect(inspected.length).toBe(beforeVerification);
        yield* host.makeDirectory(rules);
        expect(yield* verifyWorkspaceRead(read(rules))).toBe("Directory");
        yield* host.remove(rules);
        expect(yield* verifyWorkspaceRead(read(rules))).toBe("NotFound");
        const afterRemoval = inspected.length;
        expect(yield* verifyWorkspaceRead(read(rules))).toBe("NotFound");
        expect(inspected.length - afterRemoval).toBe(supported === undefined ? 1 : 0);
      }).pipe(Effect.provide(state));
      yield* (
        scenario === "unsupported"
          ? program.pipe(Effect.provideService(ReadableFileVersions, undefined))
          : program.pipe(Effect.provide(NativeReadableFileVersionsTest))
      ).pipe(Effect.provideService(FileSystem.FileSystem, counted));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect(
  "a confirmed authored root shares its validation, while child and root substitutions are refused",
  () =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const packs = path.join(root, "packs");
      const child = path.join(packs, "one");
      const home = path.join(root, "home");
      yield* host.makeDirectory(child, { recursive: true });
      const seen: string[] = [];
      const directoryChecks: string[] = [];
      const counted = FileSystem.make({
        ...host,
        lstat: (file) => Effect.sync(() => seen.push(file)).pipe(Effect.andThen(host.lstat(file))),
      });
      const state = WorkspaceStateTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(root),
        allowUninitialized: true,
      }).pipe(
        Layer.provide(WorkspaceFileWriteLocksLive),
        Layer.provide(
          ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home } })),
        ),
      );
      const model = workspaceScopeModel({ scope: "project", projectRoot: root, userHome: home });
      const selected = model.pipe(Effect.map((view) => Option.isSome(view.layout)));
      const witness = yield* ReadableFileVersions.pipe(
        Effect.provide(NativeReadableFileVersionsTest),
        Effect.provideService(FileSystem.FileSystem, counted),
      );
      const directoryVersion = witness?.directoryVersion;
      const countedVersions =
        witness && directoryVersion
          ? {
              ...witness,
              directoryVersion: (directory: string) =>
                Effect.sync(() => directoryChecks.push(directory)).pipe(
                  Effect.andThen(directoryVersion(directory)),
                ),
            }
          : witness;
      yield* Effect.gen(function* () {
        expect(seen.filter((file) => file === child)).toHaveLength(1);
        seen.length = 0;
        const witness = (yield* ReadableFileVersions)?.directoryVersion;
        const supported = witness && (yield* witness(root)) && (yield* witness(packs));
        directoryChecks.length = 0;
        const names = Effect.flatMap(FileSystem.FileSystem, (fs) => fs.readDirectory(packs));
        expect(
          yield* workspaceQuery(Effect.all([selected, selected, names], { concurrency: 3 })),
        ).toEqual([true, true, ["one"]]);
        if (supported) {
          expect(directoryChecks.filter((directory) => directory === packs)).toHaveLength(1);
          expect(directoryChecks.filter((directory) => directory === root)).toHaveLength(1);
        }
        expect(seen.filter((file) => file === child)).toHaveLength(supported ? 0 : 1);
        yield* host.remove(child, { recursive: true });
        yield* host.symlink(root, child);
        expect(yield* verifyWorkspaceRead(selected)).toBe(false);
        expect(seen).toContain(child);
        yield* host.remove(child);
        yield* host.makeDirectory(child);
        expect(yield* verifyWorkspaceRead(selected)).toBe(true);
        const saved = path.join(root, "former-packs");
        yield* host.rename(packs, saved);
        // The referent is the same validated directory, reached through a newly introduced link.
        yield* host.symlink(saved, packs);
        expect(yield* verifyWorkspaceRead(selected)).toBe(false);
      }).pipe(
        Effect.provide(state),
        Effect.provideService(ReadableFileVersions, countedVersions),
        Effect.provideService(FileSystem.FileSystem, counted),
      );
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
