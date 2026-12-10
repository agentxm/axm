import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { expect, it } from "@effect/vitest";
import { expectTypeOf } from "vitest";
import type * as Scope from "effect/Scope";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Option from "effect/Option";
import { workspaceScopeState } from "./location.js";
import { observeWorkspaceExtensionManifest } from "./extension-manifest.js";
import { ReadableFileVersions } from "../../locations/index.js";
import { NativeReadableFileVersionsTest, NativePlatformTest } from "../../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { WorkspaceTransactionScope } from "../../settlement/index.js";
import { WorkspaceTransactionScopeTest } from "../../settlement/testing.js";
import { WorkspaceStateTest } from "../testing.js";
import {
  runWorkspaceTransaction,
  workspaceQuery,
  WorkspaceReads,
  type WorkspaceOperations,
} from "../index.js";

it.effect(
  "a direct transaction checks live preconditions and postconditions under one admission, sharing repeated readbacks",
  () =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const file = path.join(root, "authority.txt");
      const reads: Array<string> = [];
      const io = FileSystem.make({
        ...host,
        readFile: (target) =>
          host.readFile(target).pipe(
            Effect.tap((bytes) =>
              Effect.sync(() => {
                if (target === file) reads.push(new TextDecoder().decode(bytes));
              }),
            ),
          ),
      });
      const state = WorkspaceStateTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(root),
        allowUninitialized: true,
      }).pipe(Layer.provide(WorkspaceFileWriteLocksLive));
      const scope = WorkspaceTransactionScopeTest({
        workspaceDir: path.join(root, ".axm"),
        settingsPath: path.join(root, "axm.json"),
        lockPath: path.join(root, "axm.lock"),
      });
      const readTwice = (expected: string) =>
        Effect.gen(function* () {
          expect(yield* (yield* WorkspaceTransactionScope).isHeld).toBe(true);
          const before = reads.length;
          const fs = yield* FileSystem.FileSystem;
          const answers = yield* Effect.all([fs.readFileString(file), fs.readFileString(file)], {
            concurrency: 2,
          });
          expect(answers).toEqual([expected, expected]);
          expect(reads.slice(before)).toEqual([expected]);
        });
      yield* host.writeFileString(file, "prepared");
      yield* workspaceQuery(
        Effect.gen(function* () {
          const prepared = yield* FileSystem.FileSystem;
          expect(yield* prepared.readFileString(file)).toBe("prepared");
          // Simulate another process editing the material before admission.
          yield* host.writeFileString(file, "admitted");
          const transaction = runWorkspaceTransaction({
            targets: [file],
            claimDefaultTargets: false,
            precondition: Effect.gen(function* () {
              yield* WorkspaceReads;
              yield* Effect.scope;
              // The closure has already captured its own durable rollback witness.
              expect(reads).toEqual(["prepared", "admitted"]);
              yield* readTwice("admitted");
            }),
            transition: Effect.flatMap(FileSystem.FileSystem, (fs) =>
              fs.writeFileString(file, "written"),
            ),
            validate: () => Effect.andThen(WorkspaceReads, readTwice("written")),
          });
          expectTypeOf<Effect.Services<typeof transaction>>().toEqualTypeOf<
            FileSystem.FileSystem | Scope.Scope | WorkspaceOperations | WorkspaceTransactionScope
          >();
          yield* transaction;
          // Retiring the transaction cannot bring the pre-admission phase back.
          expect(yield* prepared.readFileString(file)).toBe("written");
        }),
      ).pipe(
        Effect.provide(Layer.merge(state, scope)),
        Effect.provideService(FileSystem.FileSystem, io),
        Effect.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
          ),
        ),
      );
      expect(reads).toEqual(["prepared", "admitted", "admitted", "written", "written"]);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

for (const replace of [false, true]) {
  it.effect(
    `nested verification confirms the current canonical manifest with replacement ${replace}`,
    () =>
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
        const file = path.join(root, "skill.json");
        const manifest = (version: string) =>
          JSON.stringify({ owner: "@acme", type: "skill", name: "review", version });
        yield* host.writeFileString(file, manifest("1.0.0"));
        const observed: string[] = [];
        const io = FileSystem.make({
          ...host,
          readFile: (target) =>
            host.readFile(target).pipe(
              Effect.tap((bytes) =>
                Effect.sync(() => {
                  if (target === file) observed.push(new TextDecoder().decode(bytes));
                }),
              ),
            ),
        });
        const state = WorkspaceStateTest({
          scope: "project",
          projectRoot: decodeAbsolutePathSync(root),
          allowUninitialized: true,
        }).pipe(Layer.provide(WorkspaceFileWriteLocksLive));
        const scope = WorkspaceTransactionScopeTest({
          workspaceDir: path.join(root, ".axm"),
          settingsPath: path.join(root, "axm.json"),
          lockPath: path.join(root, "axm.lock"),
        });
        const version = Effect.map(
          observeWorkspaceExtensionManifest(root, "skill"),
          ({ manifest }) => manifest.version,
        );
        const inner = runWorkspaceTransaction({
          transition: Effect.void,
          validate: () =>
            version.pipe(
              Effect.map((value) => {
                expect(value).toBe("1.0.0");
              }),
            ),
        });
        yield* runWorkspaceTransaction({
          transition: Effect.gen(function* () {
            yield* inner;
            if (replace) {
              const other = path.join(root, "replacement.json");
              yield* host.writeFileString(other, manifest("2.0.0"));
              yield* host.rename(other, file);
            }
          }),
          validate: () =>
            version.pipe(
              Effect.map((value) => {
                expect(value).toBe(replace ? "2.0.0" : "1.0.0");
              }),
            ),
        }).pipe(
          Effect.provide(
            Layer.merge(state, scope).pipe(
              Layer.provideMerge(NativeReadableFileVersionsTest),
              Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, io)),
              Layer.provide(
                ConfigProvider.layer(
                  ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
                ),
              ),
            ),
          ),
        );
        expect(observed).toEqual(
          replace ? [manifest("1.0.0"), manifest("2.0.0")] : [manifest("1.0.0")],
        );
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
}

it.effect(
  "admitted queries confirm the workspace root listing, see new names and reject an unrelated port",
  () =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const visible = path.join(root, "visible");
      let listings = 0;
      const counted = FileSystem.make({
        ...host,
        readDirectory: (dir, options) =>
          Effect.sync(() => {
            if (dir === root) listings++;
          }).pipe(Effect.andThen(host.readDirectory(dir, options))),
      });
      const state = WorkspaceStateTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(root),
        allowUninitialized: true,
      }).pipe(Layer.provide(WorkspaceFileWriteLocksLive));
      const scope = WorkspaceTransactionScopeTest({
        workspaceDir: path.join(root, ".axm"),
        settingsPath: path.join(root, "axm.json"),
        lockPath: path.join(root, "axm.lock"),
      });
      const list = Effect.flatMap(FileSystem.FileSystem, (fs) => fs.readDirectory(root));
      const foreign = FileSystem.make({
        ...host,
        readDirectory: (dir) =>
          dir === root ? Effect.succeed(["foreign"]) : host.readDirectory(dir),
      });
      yield* runWorkspaceTransaction({
        claimDefaultTargets: false,
        transition: Effect.gen(function* () {
          const before = listings;
          expect(yield* workspaceQuery(list)).not.toContain("visible");
          expect(listings - before).toBe(1);
          const witness = (yield* ReadableFileVersions)?.directoryVersion;
          const supported = witness && (yield* witness(root));
          const initial = listings;
          expect(yield* workspaceQuery(Effect.all([list, list], { concurrency: 2 }))).toEqual([
            expect.not.arrayContaining(["visible"]),
            expect.not.arrayContaining(["visible"]),
          ]);
          expect(listings - initial).toBe(supported ? 0 : 1);
          expect(
            yield* workspaceQuery(list.pipe(Effect.provideService(FileSystem.FileSystem, foreign))),
          ).toEqual(["foreign"]);
          yield* host.writeFileString(visible, "created outside the query");
          const previous = listings;
          expect(yield* workspaceQuery(list)).toContain("visible");
          expect(listings - previous).toBe(1);
        }),
        validate: () =>
          list.pipe(
            Effect.tap((names) => Effect.sync(() => expect(names).toContain("visible"))),
            Effect.asVoid,
          ),
      }).pipe(
        Effect.provide(
          Layer.merge(state, scope).pipe(Layer.provideMerge(NativeReadableFileVersionsTest)),
        ),
        Effect.provideService(FileSystem.FileSystem, counted),
        Effect.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
          ),
        ),
      );
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect(
  "after lockfile publication the final verifier reads an externally replaced settings file once",
  () =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const home = path.join(root, "home");
      const settings = path.join(root, "axm.json");
      const lock = path.join(root, "axm.lock");
      const data = (owner: string) => JSON.stringify({ owner, agents: [] });
      yield* host.writeFileString(settings, data("@one"));
      yield* host.writeFileString(lock, "version = 1\n");
      const reads: string[] = [];
      const counted = FileSystem.make({
        ...host,
        readFile: (file) =>
          host.readFile(file).pipe(
            Effect.tap((bytes) =>
              Effect.sync(() => {
                if (file === settings) reads.push(new TextDecoder().decode(bytes));
              }),
            ),
          ),
      });
      const state = WorkspaceStateTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(root),
        allowUninitialized: true,
      }).pipe(Layer.provide(WorkspaceFileWriteLocksLive));
      const scope = WorkspaceTransactionScopeTest({
        workspaceDir: path.join(root, ".axm"),
        settingsPath: settings,
        lockPath: lock,
      });
      const selected = workspaceScopeState({
        scope: "project",
        projectRoot: root,
        userHome: home,
      }).pipe(
        Effect.flatMap((view) => view.settings),
        Effect.map((value) => Option.getOrUndefined(value)?.owner),
      );
      const transaction = runWorkspaceTransaction({
        claimDefaultTargets: false,
        precondition: selected.pipe(
          Effect.tap((owner) => Effect.sync(() => expect(owner).toBe("@one"))),
          Effect.asVoid,
        ),
        transition: Effect.gen(function* () {
          const next = path.join(root, "selected.lock");
          yield* host.writeFileString(next, "version = 1\n# published\n");
          yield* host.rename(next, lock);
          yield* host.writeFileString(path.join(root, "external.json"), data("@two"));
          yield* host.rename(path.join(root, "external.json"), settings);
        }),
        validate: () =>
          Effect.gen(function* () {
            expect(yield* (yield* WorkspaceTransactionScope).isHeld).toBe(true);
            const answers = yield* Effect.all([selected, selected], { concurrency: 2 });
            expect(answers).toEqual(["@two", "@two"]);
            expect(reads.filter((text) => text === data("@two"))).toHaveLength(1);
          }),
      });
      yield* transaction.pipe(
        Effect.provide(
          Layer.merge(state, scope).pipe(Layer.provideMerge(NativeReadableFileVersionsTest)),
        ),
        Effect.provideService(FileSystem.FileSystem, counted),
        Effect.provide(
          ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home } })),
        ),
      );
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
