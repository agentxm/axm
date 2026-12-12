import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { vi } from "vitest";
import { Hash } from "node:crypto";
import { computeMaterializedTreeIntegrity } from "./materialized-tree.js";
import { ReadableFileVersions } from "../../locations/index.js";
import { NativePlatformTest, NativeReadableFileVersionsTest } from "../../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { WorkspaceTransactionScopeTest } from "../../settlement/testing.js";
import { WorkspaceStateTest } from "../testing.js";
import { AcceptedResolutionWriter } from "./accepted-resolution-writer.js";
import { persistedWorkspaceLockfile } from "./lockfile-reader.js";
import { SettingsReader } from "./settings-reader.js";
import { WorkspaceLocation } from "./location.js";
import { resolveUserWorkspaceLayout } from "./layout.js";
import { selectPublishedPackage, withPublishedPackageReads } from "./transaction-file-reads.js";
import { runWorkspaceTransaction } from "./transaction.js";
import { prepareWorkspaceRead, verifyWorkspaceRead } from "./workspace-operations.js";

it.effect.each(["native", "unversioned"] as const)(
  "confirms admitted documents with a %s port, sees a competing same-length edit and releases them after rollback",
  (mode) =>
    Effect.gen(function* () {
      const real = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* real.realPath(yield* real.makeTempDirectoryScoped());
      const settingsPath = path.join(root, "axm.json");
      const lockPath = path.join(root, "axm.lock");
      const first = '{"owner":"@one","agents":[]}\n';
      const second = '{"owner":"@two","agents":[]}\n';
      yield* real.writeFileString(settingsPath, first);
      yield* real.writeFileString(lockPath, "version = 1\n");
      const state = WorkspaceStateTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(root),
        allowUninitialized: true,
      }).pipe(Layer.provide(WorkspaceFileWriteLocksLive));
      const admission = WorkspaceTransactionScopeTest({
        workspaceDir: path.join(root, ".axm"),
        settingsPath,
        lockPath,
      });
      const files: string[] = [];
      const attempts: string[] = [];
      const directory = path.join(root, "published");
      const body = path.join(directory, "body");
      const listings: string[] = [];
      yield* real.makeDirectory(directory);
      yield* real.writeFileString(body, "one");
      const counted = FileSystem.make({
        ...real,
        readDirectory: (target, options) =>
          Effect.suspend(() => {
            if (target === directory) listings.push(target);
            return real.readDirectory(target, options);
          }),
        readFile: (file) =>
          Effect.suspend(() => {
            attempts.push(file);
            return real.readFile(file).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  files.push(file);
                }),
              ),
            );
          }),
      });
      const both = Effect.gen(function* () {
        const owner = yield* (yield* SettingsReader).owner;
        const resolution = yield* persistedWorkspaceLockfile;
        return [Option.getOrUndefined(owner), Option.isSome(resolution)] as const;
      });
      const stats = () => [
        files.filter((f) => f === settingsPath).length,
        files.filter((f) => f === lockPath).length,
      ];
      const parse = vi.spyOn(JSON, "parse");
      try {
        const run = Effect.gen(function* () {
          const versions = yield* ReadableFileVersions;
          const settingsVersion = yield* (
            versions?.version(settingsPath) ?? Effect.succeed(undefined)
          );
          const lockVersion = yield* versions?.version(lockPath) ?? Effect.succeed(undefined);
          const outcome = yield* runWorkspaceTransaction({
            claimDefaultTargets: false,
            transition: Effect.gen(function* () {
              const fact = prepareWorkspaceRead(
                Effect.gen(function* () {
                  const port = yield* FileSystem.FileSystem;
                  return {
                    body: yield* port.readFileString(body),
                    members: [...(yield* port.readDirectory(directory))].sort(),
                  };
                }),
                "observations",
              );
              const bodyReads = () => files.filter((file) => file === body).length;
              const confirmsFile =
                (yield* versions?.version(body) ?? Effect.succeed(undefined)) !== undefined;
              const confirmsMembers =
                (yield* versions?.directoryVersion?.(directory) ?? Effect.succeed(undefined)) !==
                undefined;
              yield* withPublishedPackageReads(undefined, (observe) =>
                Effect.gen(function* () {
                  yield* observe(selectPublishedPackage(directory));
                  const first = yield* observe(fact);
                  expect(first).toEqual({ body: "one", members: ["body"] });
                  expect(yield* observe(fact)).toEqual(first);
                  expect([bodyReads(), listings.length]).toEqual([
                    confirmsFile ? 1 : 2,
                    confirmsMembers ? 1 : 2,
                  ]);
                  // The separate validator reads live even while the publisher still owns its selection.
                  const prior = [bodyReads(), listings.length];
                  expect(yield* fact).toEqual(first);
                  expect([bodyReads(), listings.length]).toEqual(prior.map((n) => n + 1));
                  const time = yield* real.stat(body);
                  yield* real.writeFileString(body, "two");
                  if (Option.isSome(time.mtime))
                    yield* real.utimes(body, time.mtime.value, time.mtime.value);
                  yield* real.writeFileString(path.join(directory, "additional"), "new");
                  expect(yield* observe(fact)).toEqual({
                    body: "two",
                    members: ["additional", "body"],
                  });
                  expect([bodyReads(), listings.length]).toEqual([
                    confirmsFile ? 3 : 4,
                    confirmsMembers ? 3 : 4,
                  ]);
                }),
              );
              const before = [bodyReads(), listings.length];
              expect((yield* fact).body).toBe("two");
              expect([bodyReads(), listings.length]).toEqual(before.map((n) => n + 1));
              files.length = 0;
              expect(parse.mock.calls.filter(([text]) => text === first)).toHaveLength(1);
              parse.mockClear();
              expect(yield* prepareWorkspaceRead(both, "documents")).toEqual(["@one", true]);
              expect(stats()).toEqual([1, 1]);
              const afterAdmission = yield* verifyWorkspaceRead(
                Effect.gen(function* () {
                  const io = yield* FileSystem.FileSystem;
                  expect(new TextDecoder().decode(yield* io.readFile(settingsPath))).toBe(first);
                  return yield* both;
                }),
              );
              expect(afterAdmission).toEqual(["@one", true]);
              const unchanged = [
                settingsVersion === undefined ? 2 : 1,
                lockVersion === undefined ? 2 : 1,
              ] as const;
              expect(stats()).toEqual(unchanged);
              expect(parse.mock.calls.filter(([text]) => text === first)).toHaveLength(0);
              const writeBase = (yield* AcceptedResolutionWriter).removeAccepted("skill", "absent");
              yield* writeBase;
              expect(stats()).toEqual([
                unchanged[0],
                unchanged[1] + (lockVersion === undefined ? 1 : 0),
              ]);
              const original = yield* real.stat(settingsPath);
              yield* real.writeFileString(settingsPath, second);
              if (Option.isSome(original.mtime))
                yield* real.utimes(settingsPath, original.mtime.value, original.mtime.value);
              yield* real.remove(lockPath);
              expect(yield* verifyWorkspaceRead(both)).toEqual(["@two", false]);
              expect(stats()).toEqual([
                unchanged[0] + 1,
                unchanged[1] + (lockVersion === undefined ? 1 : 0),
              ]);
              yield* real.writeFileString(lockPath, "version = 2\n");
              const invalidBase = yield* writeBase.pipe(Effect.result);
              expect(invalidBase).toMatchObject({
                _tag: "Failure",
                failure: { _tag: "LockfileVersionUnsupported" },
              });
              const invalid = yield* verifyWorkspaceRead(both).pipe(Effect.result);
              expect(invalid).toMatchObject({
                _tag: "Failure",
                failure: { _tag: "LockfileVersionUnsupported" },
              });
              const inherited = (yield* resolveUserWorkspaceLayout(
                (yield* WorkspaceLocation).userHome,
              )).settingsPath;
              const selection = Effect.flatMap(SettingsReader, (reader) => reader.defaultRegistry);
              attempts.length = 0;
              const originalRegistry = yield* verifyWorkspaceRead(selection);
              expect(yield* verifyWorkspaceRead(selection)).toBe(originalRegistry);
              expect(attempts.filter((file) => file === inherited)).toHaveLength(
                mode === "native" ? 0 : 2,
              );
              yield* real.makeDirectory(path.dirname(inherited), { recursive: true });
              yield* real.writeFileString(
                inherited,
                '{"defaultRegistry":"created-during-admission"}',
              );
              expect(yield* verifyWorkspaceRead(selection)).toBe("created-during-admission");
              expect(attempts.filter((file) => file === inherited)).toHaveLength(
                mode === "native" ? 1 : 3,
              );
              return yield* Effect.fail("rollback");
            }),
            validate: () => Effect.void,
          }).pipe(Effect.result);
          expect(outcome).toMatchObject({ _tag: "Failure", failure: "rollback" });
          expect(yield* real.readFileString(settingsPath)).toBe(second);
          yield* real.writeFileString(lockPath, "version = 1\n");
          files.length = 0;
          expect(
            yield* runWorkspaceTransaction({
              claimDefaultTargets: false,
              transition: prepareWorkspaceRead(both, "documents"),
              validate: () => Effect.void,
            }),
          ).toEqual(["@two", true]);
          expect(stats()).toEqual([1, 1]);
        }).pipe(
          Effect.provide(
            Layer.merge(state, admission).pipe(
              Layer.provide(
                ConfigProvider.layer(
                  ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
                ),
              ),
            ),
          ),
        );
        yield* run.pipe(
          Effect.provide(
            mode === "native"
              ? NativeReadableFileVersionsTest
              : Layer.succeed(ReadableFileVersions, {
                  fileSystem: counted,
                  version: () => Effect.succeed(undefined),
                }),
          ),
          Effect.provideService(FileSystem.FileSystem, counted),
        );
      } finally {
        parse.mockRestore();
      }
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect(
  "published tree readers reselect each native input and share its strict frame until the file or membership changes",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const selected = path.join(root, "published");
      const body = path.join(selected, "body");
      const settingsPath = path.join(root, "axm.json");
      const lockPath = path.join(root, "axm.lock");
      yield* fs.makeDirectory(selected);
      yield* fs.writeFileString(settingsPath, "{}");
      yield* fs.writeFileString(body, "first");
      let physicalReads = 0;
      const counted = FileSystem.make({
        ...fs,
        readFile: (file) =>
          Effect.suspend(() => {
            if (file === body) physicalReads++;
            return fs.readFile(file);
          }),
      });
      const frame = yield* Effect.acquireRelease(
        Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
        (spy) => Effect.sync(() => spy.mockRestore()),
      );
      const marker = (part: unknown) =>
        part instanceof Uint8Array &&
        Buffer.from(part).toString("utf8") === "agentxm-materialized-tree";
      const frames = () => frame.mock.calls.filter(([part]) => marker(part)).length;
      const run = Effect.gen(function* () {
        const versions = yield* ReadableFileVersions;
        const canConfirm =
          (yield* versions?.version(body) ?? Effect.succeed(undefined)) !== undefined;
        let checks = 0;
        const observedVersions = versions && {
          ...versions,
          ...(versions.versionOrMissing
            ? {
                versionOrMissing: (file: string) =>
                  Effect.suspend(() => {
                    if (file === body) checks++;
                    return (versions.versionOrMissing ?? versions.version)(file);
                  }),
              }
            : {
                version: (file: string) =>
                  Effect.suspend(() => {
                    if (file === body) checks++;
                    return versions.version(file);
                  }),
              }),
        };
        const digest = prepareWorkspaceRead(
          computeMaterializedTreeIntegrity(selected),
          "observations",
        );
        const read = runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: withPublishedPackageReads(selected, (observe) =>
            Effect.gen(function* () {
              const initial = yield* observe(digest);
              expect([frames(), physicalReads]).toEqual([1, 1]);
              const before = checks;
              expect(yield* observe(digest)).toBe(initial);
              if (canConfirm) expect(checks).toBeGreaterThan(before);
              expect([frames(), physicalReads]).toEqual(canConfirm ? [1, 1] : [2, 2]);
              // Another validator cannot use the publisher's selection merely because its path matches.
              expect(yield* digest).toBe(initial);
              const afterFresh = canConfirm ? 2 : 3;
              expect([frames(), physicalReads]).toEqual([afterFresh, afterFresh]);
              const time = (yield* fs.stat(body)).mtime;
              yield* fs.writeFileString(body, "other");
              if (Option.isSome(time)) yield* fs.utimes(body, time.value, time.value);
              const changed = yield* observe(digest);
              expect(changed).not.toBe(initial);
              expect([frames(), physicalReads]).toEqual([afterFresh + 1, afterFresh + 1]);
              yield* fs.makeDirectory(path.join(selected, "new-directory"));
              expect(yield* observe(digest)).not.toBe(changed);
              expect(frames()).toBe(afterFresh + 2);
            }),
          ),
          validate: () => Effect.void,
        });
        yield* read.pipe(Effect.provideService(ReadableFileVersions, observedVersions));
      }).pipe(
        Effect.provide(
          Layer.merge(
            WorkspaceStateTest({
              scope: "project",
              projectRoot: decodeAbsolutePathSync(root),
              allowUninitialized: true,
            }).pipe(Layer.provide(WorkspaceFileWriteLocksLive)),
            WorkspaceTransactionScopeTest({
              workspaceDir: path.join(root, ".axm"),
              settingsPath,
              lockPath,
            }),
          ).pipe(
            Layer.provide(
              ConfigProvider.layer(
                ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
              ),
            ),
            Layer.provideMerge(NativeReadableFileVersionsTest),
          ),
        ),
        Effect.provideService(FileSystem.FileSystem, counted),
      );
      yield* run;
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
