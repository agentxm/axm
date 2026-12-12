import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { parseTOML } from "toml-eslint-parser";
import { vi } from "vitest";
import { ReadableFileVersions } from "../../../../locations/index.js";
import * as Option from "effect/Option";
import { SettingsWriter } from "../../settings-writer.js";
import {
  NativePlatformTest,
  NativeReadableFileVersionsTest,
} from "../../../../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../../../../settlement/live.js";
import { WorkspaceTransactionScopeTest } from "../../../../settlement/testing.js";
import { LockfileSchema } from "../../../desired/lockfile/schema.js";
import { WorkspaceStateTest } from "../../../testing.js";
import { WorkspaceDocuments, withAcceptedResolutionBatch } from "../../documents.js";
import { runWorkspaceTransaction } from "../../transaction.js";
import { prepareWorkspaceRead } from "../../workspace-operations.js";
import { FilesystemWorkspaceDocuments } from "./documents.js";

vi.mock("toml-eslint-parser", { spy: true });

it.effect.each([false, true])(
  "accepted package batches select current lock contents after rollback protection, replaced: %s",
  (replaced) =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const paths = {
        workspaceDir: path.join(root, ".axm"),
        settingsPath: path.join(root, "axm.json"),
        lockPath: path.join(root, "axm.lock"),
      };
      const lock = (name: string) =>
        [
          "version = 1",
          "[[package]]",
          `id = "_local/project/${name}"`,
          `source = { path = "${name}", format = "native" }`,
          `tree = "sha256-tree-v2:${"0".repeat(64)}"`,
          `[skills.${name}]`,
          `package = "_local/project/${name}"`,
          `name = "${name}"`,
          "",
        ].join("\n");
      yield* host.writeFileString(paths.settingsPath, "{}");
      yield* host.writeFileString(paths.lockPath, lock("old"));
      const backups: string[] = [];
      const reads: string[] = [];
      const port = FileSystem.make({
        ...host,
        copy: (from, to, options) =>
          host.copy(from, to, options).pipe(
            Effect.tap(() =>
              Effect.sync(() => {
                if (from === paths.lockPath && to.endsWith(".snap")) backups.push(to);
              }),
            ),
          ),
        readFile: (file) =>
          host.readFile(file).pipe(
            Effect.tap((data) =>
              Effect.sync(() => {
                if (file === paths.lockPath) reads.push(new TextDecoder().decode(data));
              }),
            ),
          ),
      });
      const workspace = WorkspaceStateTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(root),
        allowUninitialized: true,
      });
      const layers = Layer.merge(
        Layer.provideMerge(FilesystemWorkspaceDocuments, workspace),
        WorkspaceTransactionScopeTest(paths),
      ).pipe(
        Layer.provide(WorkspaceFileWriteLocksLive),
        Layer.provideMerge(NativeReadableFileVersionsTest),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
          ),
        ),
      );
      yield* runWorkspaceTransaction({
        targets: [paths.lockPath],
        claimDefaultTargets: false,
        transition: Effect.gen(function* () {
          expect(backups).toHaveLength(1);
          const backup = backups[0];
          if (backup === undefined) return yield* Effect.die("Expected a physical lockfile backup");
          expect(yield* host.readFileString(backup)).toBe(lock("old"));
          if (replaced) {
            const replacement = path.join(root, "next.lock");
            yield* host.writeFileString(replacement, lock("new"));
            yield* host.rename(replacement, paths.lockPath);
          }
          const documents = yield* WorkspaceDocuments;
          const before = reads.length;
          const pair = yield* withAcceptedResolutionBatch(
            Effect.all([documents.acceptedResolutions, documents.acceptedResolutions], {
              concurrency: 2,
            }),
            documents,
          );
          for (const current of pair)
            expect(Object.keys(current.skills)).toEqual([replaced ? "new" : "old"]);
          expect(reads.length - before).toBeLessThanOrEqual(1);
          if (replaced) expect(reads.slice(before)).toEqual([lock("new")]);
          expect(yield* host.readFileString(backup)).toBe(lock("old"));
        }),
        validate: () => Effect.void,
      }).pipe(Effect.provide(layers), Effect.provideService(FileSystem.FileSystem, port));
      expect(yield* host.readFileString(paths.lockPath)).toBe(lock(replaced ? "new" : "old"));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect.each([false, true])(
  "writers share selected document grammar only after checking current settings and lossless lockfile bytes, changed: %s",
  (changed) =>
    Effect.gen(function* () {
      const real = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* real.realPath(yield* real.makeTempDirectoryScoped());
      const settingsPath = path.join(root, "axm.json");
      const lockPath = path.join(root, "axm.lock");
      const firstJson = '{  "owner": "@one", "agents": [] }\n';
      const nextJson = '{   "owner": "@two", "agents": [] }\n';
      const firstLock = "version = 1\n[tool.preserved]\nvalue = 9223372036854775807\n";
      const nextLock = "version = 1\n[tool.preserved]\nvalue = 9223372036854775806\n";
      yield* real.writeFileString(settingsPath, firstJson);
      yield* real.writeFileString(lockPath, firstLock);
      const projectRoot = decodeAbsolutePathSync(root);
      const state = WorkspaceStateTest({ scope: "project", projectRoot, allowUninitialized: true });
      const workspace = Layer.provideMerge(FilesystemWorkspaceDocuments, state);
      const admitted = WorkspaceTransactionScopeTest({
        workspaceDir: path.join(root, ".axm"),
        settingsPath,
        lockPath,
      });
      const layers = Layer.merge(workspace, admitted).pipe(
        Layer.provide(WorkspaceFileWriteLocksLive),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
          ),
        ),
      );
      const reads: string[] = [];
      const counted = FileSystem.make({
        ...real,
        readFile: (file) =>
          Effect.suspend(() => {
            if (file === settingsPath || file === lockPath) reads.push(file);
            return real.readFile(file);
          }),
      });
      const parseJson = vi.spyOn(JSON, "parse");
      const parseToml = vi.mocked(parseTOML);
      try {
        parseToml.mockClear();
        yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: Effect.gen(function* () {
            const documents = yield* WorkspaceDocuments;
            expect(parseJson.mock.calls.filter(([raw]) => raw === firstJson)).toHaveLength(1);
            expect(parseToml.mock.calls.filter(([raw]) => raw === firstLock)).toHaveLength(0);
            const [settings, base] = yield* prepareWorkspaceRead(
              Effect.all([documents.settings(), documents.acceptedResolutions]),
              "documents",
            );
            if (changed) {
              yield* real.writeFileString(settingsPath, nextJson);
              yield* real.writeFileString(lockPath, nextLock);
            }
            reads.length = 0;
            yield* documents.writeSettings(
              { ...settings, owner: decodeHandleSync("@result") },
              { roundTrip: false },
            );
            const next = yield* Schema.decodeUnknownEffect(LockfileSchema)({
              version: 1,
              package: [
                {
                  id: "_local/project/test",
                  source: { path: "test", format: "native" },
                  tree: "sha256-tree-v2:" + "0".repeat(64),
                },
              ],
              skills: { test: { package: "_local/project/test", name: "test" } },
            });
            yield* documents.commitAcceptedResolutions(base, next, { roundTrip: false });
            expect(reads).toContain(settingsPath);
            expect(reads).toContain(lockPath);
            expect(parseJson.mock.calls.filter(([raw]) => raw === firstJson)).toHaveLength(1);
            expect(parseJson.mock.calls.filter(([raw]) => raw === nextJson)).toHaveLength(
              changed ? 1 : 0,
            );
            expect(parseToml.mock.calls.filter(([raw]) => raw === firstLock)).toHaveLength(1);
            expect(parseToml.mock.calls.filter(([raw]) => raw === nextLock)).toHaveLength(
              changed ? 1 : 0,
            );
            expect(yield* real.readFileString(settingsPath)).toBe(
              (changed ? nextJson : firstJson).replace(changed ? "@two" : "@one", "@result"),
            );
            const actual = yield* real.readFileString(lockPath);
            expect(actual).toContain(changed ? "9223372036854775806" : "9223372036854775807");
            expect(actual).toContain("_local/project/test");
          }),
          validate: () => Effect.void,
        }).pipe(Effect.provide(layers), Effect.provideService(FileSystem.FileSystem, counted));
      } finally {
        parseJson.mockRestore();
        parseToml.mockClear();
      }
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect.each([
  "unchanged",
  "startup defaults",
  "current",
  "replacement",
  "unversioned",
  "foreign port",
] as const)(
  "settings publication checks the live patch base through its selected filesystem: %s",
  (mode) =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const settings = path.join(root, "axm.json");
      const initial = '{ "owner":"@one", "agents":[] }\n';
      const replacement = '{ "owner":"@two","agents": [] }\n';
      expect(replacement.length).toBe(initial.length);
      yield* host.writeFileString(settings, initial);
      const old = yield* host.stat(settings);
      const startup = mode === "startup defaults";
      if (startup) yield* host.remove(settings);
      const next = decodeHandleSync(mode === "unchanged" || startup ? "@one" : "@end");
      let writerProbes = 0;
      const payloads: string[] = [];
      const counted = FileSystem.make({
        ...host,
        makeDirectory: (directory, options) =>
          Effect.gen(function* () {
            const span = yield* Effect.option(Effect.currentSpan);
            if (
              directory === root &&
              Option.isSome(span) &&
              span.value.name === "axm.publish.document"
            ) {
              writerProbes++;
              if (mode === "replacement") {
                const incoming = settings + ".replacement";
                yield* host.writeFileString(incoming, replacement);
                if (Option.isSome(old.mtime))
                  yield* host.utimes(incoming, old.mtime.value, old.mtime.value);
                yield* host.rename(incoming, settings);
              }
            }
            return yield* host.makeDirectory(directory, options);
          }),
        readFile: (file) =>
          Effect.gen(function* () {
            const bytes = yield* host.readFile(file);
            if (file === settings) {
              const span = yield* Effect.option(Effect.currentSpan);
              if (Option.isSome(span) && span.value.name === "axm.publish.document")
                payloads.push(new TextDecoder().decode(bytes));
            }
            return bytes;
          }),
      });
      const versions =
        mode === "unversioned" || mode === "foreign port"
          ? Layer.succeed(ReadableFileVersions, {
              fileSystem: mode === "foreign port" ? host : counted,
              version: () => Effect.succeed(undefined),
            })
          : NativeReadableFileVersionsTest;
      const state = WorkspaceStateTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(root),
        ...(startup ? { initialSettings: { owner: next, agents: [] } } : {}),
        allowUninitialized: true,
      });
      const admission = WorkspaceTransactionScopeTest({
        workspaceDir: path.join(root, ".axm"),
        settingsPath: settings,
        lockPath: path.join(root, "axm.lock"),
      });
      const dependencies = Layer.merge(state, admission).pipe(
        Layer.provideMerge(versions),
        Layer.provide(WorkspaceFileWriteLocksLive),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
          ),
        ),
      );
      yield* runWorkspaceTransaction({
        claimDefaultTargets: false,
        transition: Effect.gen(function* () {
          yield* (yield* SettingsWriter).setOwner(next);
        }),
        validate: () => Effect.void,
      }).pipe(Effect.provide(dependencies), Effect.provideService(FileSystem.FileSystem, counted));
      expect(writerProbes).toBe(mode === "unchanged" ? 0 : 1);
      expect(payloads).toEqual(
        startup || mode === "current" || mode === "unchanged"
          ? []
          : [mode === "replacement" ? replacement : initial],
      );
      const actual = yield* host.readFileString(settings);
      if (startup) {
        expect(JSON.parse(actual)).toEqual({ owner: "@one", agents: [] });
        return;
      }
      expect(actual).toBe(
        mode === "replacement"
          ? replacement.replace("@two", "@end")
          : initial.replace("@one", next),
      );
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
