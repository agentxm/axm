import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { expect, it } from "@effect/vitest";
import { vi } from "vitest";
import YAML from "yaml";
import { parseTOML } from "toml-eslint-parser";
vi.mock("toml-eslint-parser", { spy: true });
import {
  parseFrontmatterEffect,
  readManifestJsonSyntax,
  readSkillMd,
  readSkillMetadata,
} from "@agentxm/extension-content";
import { createHash } from "node:crypto";
import { observePackageContentHash } from "./package-hash.js";
import {
  computeMaterializedTreeDigests,
  observeMaterializedTreeIntegrity,
} from "./materialized-tree.js";
vi.mock("node:crypto", { spy: true });
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { ReadableFileVersions } from "../../locations/index.js";
import { SettingsReader } from "./settings-reader.js";
import { NativePlatformTest, NativeReadableFileVersionsTest } from "../../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { WorkspaceStateTest } from "../testing.js";
import { LockfileReader, persistedWorkspaceLockfile } from "./lockfile-reader.js";
import {
  WorkspaceOperations,
  WorkspaceReads,
  prepareWorkspaceRead,
  verifyWorkspaceRead,
  withLiveWorkspaceObservations,
  workspaceQuery,
} from "../index.js";

const exercise = Effect.gen(function* () {
  const host = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
  const file = path.join(root, "axm.lock");
  yield* host.writeFileString(file, "version = 1\n");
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
  let physicalReads = 0;
  const counted = FileSystem.make({
    ...host,
    readFile: (name) =>
      host.readFile(name).pipe(
        Effect.tap(() =>
          Effect.sync(() => {
            if (name === file) physicalReads++;
          }),
        ),
      ),
  });
  const twoReaders = Effect.gen(function* () {
    const accepted = yield* LockfileReader;
    const [persisted, logical] = yield* Effect.all(
      [persistedWorkspaceLockfile, accepted.lockfile],
      { concurrency: 2 },
    );
    expect(Option.getOrUndefined(persisted)).toEqual(logical);
    return logical.lockfileVersion;
  });
  yield* Effect.gen(function* () {
    const mode = Effect.map(WorkspaceReads, (reads) => reads.mode);
    expect(yield* prepareWorkspaceRead(mode, "documents")).toBe("documents");
    expect(yield* mode.pipe(prepareWorkspaceRead("observations"))).toBe("observations");
    yield* workspaceQuery(Effect.void);
    expect(physicalReads).toBe(0);
    yield* workspaceQuery(
      Effect.gen(function* () {
        expect(yield* twoReaders).toBe(1);
        expect(yield* workspaceQuery(twoReaders)).toBe(1);
        expect(physicalReads).toBe(1);
        yield* host.remove(file);
        expect(Option.isNone(yield* verifyWorkspaceRead(persistedWorkspaceLockfile))).toBe(true);
        // A retained parent reader observes the independent removal after verification.
        expect(Option.isNone(yield* persistedWorkspaceLockfile)).toBe(true);
      }),
    );
    const packageRoot = path.join(root, "package");
    const packageFile = path.join(packageRoot, "entry.txt");
    yield* host.makeDirectory(packageRoot);
    yield* host.writeFileString(packageFile, "first");
    yield* workspaceQuery(
      Effect.gen(function* () {
        const initial = vi.mocked(createHash).mock.calls.length;
        const [a, b] = yield* Effect.all(
          [observePackageContentHash(packageRoot), observePackageContentHash(packageRoot)],
          { concurrency: 2 },
        );
        expect(a).toBe(b);
        // The recorded format hashes the entry frames, then hashes that digest into a SourceHash.
        expect(vi.mocked(createHash).mock.calls.length - initial).toBe(2);
        yield* host.writeFileString(packageFile, "changed");
        expect(yield* verifyWorkspaceRead(observePackageContentHash(packageRoot))).not.toBe(a);
        expect(vi.mocked(createHash).mock.calls.length - initial).toBe(4);
      }),
    );
    yield* workspaceQuery(
      Effect.gen(function* () {
        const start = vi.mocked(createHash).mock.calls.length;
        const rich = yield* computeMaterializedTreeDigests(packageRoot);
        expect(vi.mocked(createHash).mock.calls.length - start).toBe(3);
        expect(yield* observeMaterializedTreeIntegrity(packageRoot)).toBe(rich.treeIntegrity);
        expect(vi.mocked(createHash).mock.calls.length - start).toBe(3);
        yield* verifyWorkspaceRead(
          Effect.gen(function* () {
            const narrow = yield* observeMaterializedTreeIntegrity(packageRoot);
            const later = yield* computeMaterializedTreeDigests(packageRoot);
            expect(later.treeIntegrity).toBe(narrow);
            expect(later.contentHash).toBe(rich.contentHash);
          }),
        );
        expect(vi.mocked(createHash).mock.calls.length - start).toBe(6);
      }),
    );
    let releases = 0;
    yield* Effect.scoped(
      Effect.gen(function* () {
        yield* prepareWorkspaceRead(
          Effect.acquireRelease(Effect.succeed(root), () =>
            Effect.sync(() => {
              releases++;
            }),
          ),
          "documents",
        );
        expect(releases).toBe(0);
      }),
    );
    expect(releases).toBe(1);
  }).pipe(Effect.provideService(FileSystem.FileSystem, counted), Effect.provide(state));
});

it.effect(
  "a new workspace query inherits independent reader sharing, freshness and caller-owned resource lifetime",
  () => exercise.pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

for (const scenario of [
  "unchanged",
  "edit",
  "alternate-port",
  "independent",
  "unknown-version",
  "without-version-service",
  "empty-query",
  "split-demands",
  "changed-lock",
  "changed-between-decisions",
] as const) {
  it.effect(
    `first workspace decision validates initialized settings and lock against its own source: ${scenario}`,
    () =>
      Effect.scoped(
        Effect.gen(function* () {
          const host = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
          const settingsFile = path.join(root, "axm.json");
          const lockFile = path.join(root, "axm.lock");
          const first = JSON.stringify({ owner: "@one" });
          const next = JSON.stringify({ owner: "@two" });
          const fixed = new Date("2020-01-02T00:00:00Z");
          yield* host.writeFileString(settingsFile, first);
          yield* host.utimes(settingsFile, fixed, fixed);
          yield* host.writeFileString(lockFile, "version = 1\n");
          const physical = { settings: 0, lock: 0 };
          const toml = vi.mocked(parseTOML);
          toml.mockClear();
          const read = (file: string, substitute: boolean) =>
            Effect.suspend(() => {
              if (file === settingsFile) {
                physical.settings++;
                if (substitute) return Effect.succeed(new TextEncoder().encode(next));
              }
              if (file === lockFile) physical.lock++;
              return host.readFile(file);
            });
          const selected = FileSystem.make({ ...host, readFile: (file) => read(file, false) });
          const alternate = FileSystem.make({ ...host, readFile: (file) => read(file, true) });
          const parse = yield* Effect.acquireRelease(
            Effect.sync(() => vi.spyOn(JSON, "parse")),
            (recorder) =>
              Effect.sync(() => {
                recorder.mockRestore();
              }),
          );
          const state = WorkspaceStateTest({
            scope: "project",
            projectRoot: decodeAbsolutePathSync(root),
          }).pipe(
            Layer.provide(WorkspaceFileWriteLocksLive),
            Layer.provide(
              ConfigProvider.layer(
                ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
              ),
            ),
          );
          const answers = Effect.gen(function* () {
            const settings = yield* SettingsReader;
            const lock = yield* LockfileReader;
            const [owner, document, logical, persisted] = yield* Effect.all(
              [settings.owner, settings.settings, lock.lockfile, persistedWorkspaceLockfile],
              { concurrency: 4 },
            );
            expect(document.owner).toBe(Option.getOrUndefined(owner));
            expect(logical).toEqual(Option.getOrUndefined(persisted));
            return document.owner;
          });
          const program = Effect.gen(function* () {
            expect(physical).toEqual({ settings: 1, lock: 1 });
            if (scenario === "edit") {
              yield* host.writeFileString(settingsFile, next);
              yield* host.utimes(settingsFile, fixed, fixed);
            }
            if (scenario === "empty-query") yield* workspaceQuery(Effect.void);
            if (scenario === "split-demands" || scenario === "changed-between-decisions") {
              const firstReader = yield* workspaceQuery(
                Effect.flatMap(SettingsReader, (reader) => reader.owner),
              );
              expect(Option.getOrUndefined(firstReader)).toBe("@one");
              if (scenario === "changed-between-decisions") {
                yield* host.writeFileString(settingsFile, next);
                yield* host.utimes(settingsFile, fixed, fixed);
              }
            }
            if (scenario === "changed-lock") {
              yield* workspaceQuery(Effect.void);
              yield* host.writeFileString(lockFile, "version = 2\n");
              const rejected = yield* verifyWorkspaceRead(answers).pipe(Effect.result);
              expect(rejected).toMatchObject({
                _tag: "Failure",
                failure: { _tag: "LockfileVersionUnsupported" },
              });
              expect(toml.mock.calls.filter(([raw]) => raw === "version = 1\n")).toHaveLength(1);
              expect(toml.mock.calls.filter(([raw]) => raw === "version = 2\n")).toHaveLength(1);
              expect(physical.lock).toBe(2);
              return;
            }
            const decision =
              scenario === "independent" ? verifyWorkspaceRead(answers) : workspaceQuery(answers);
            const result = yield* scenario === "alternate-port"
              ? decision.pipe(Effect.provideService(FileSystem.FileSystem, alternate))
              : decision;
            const edited =
              scenario === "edit" ||
              scenario === "alternate-port" ||
              scenario === "changed-between-decisions";
            expect(result).toBe(edited ? "@two" : "@one");
            const witness = yield* ReadableFileVersions;
            const settingsVersion = yield* (
              witness?.version(settingsFile) ?? Effect.succeed(undefined)
            );
            const lockVersion = yield* witness?.version(lockFile) ?? Effect.succeed(undefined);
            const independent = scenario === "independent" || scenario === "alternate-port";
            const settingsReads = edited || independent || settingsVersion === undefined ? 2 : 1;
            expect(physical).toEqual({
              settings: settingsReads,
              lock: independent || lockVersion === undefined ? 2 : 1,
            });
            expect(
              parse.mock.calls.filter(([text]) => text === first || text === next),
            ).toHaveLength(edited ? 2 : 1);
            expect(toml.mock.calls.filter(([raw]) => raw === "version = 1\n")).toHaveLength(
              scenario === "alternate-port" ? 2 : 1,
            );
          }).pipe(Effect.provide(state));
          if (scenario === "unknown-version") {
            yield* program.pipe(
              Effect.provideService(ReadableFileVersions, {
                fileSystem: selected,
                version: () => Effect.succeed(undefined),
              }),
              Effect.provideService(FileSystem.FileSystem, selected),
            );
          } else if (scenario === "without-version-service") {
            yield* program.pipe(
              Effect.provideService(ReadableFileVersions, undefined),
              Effect.provideService(FileSystem.FileSystem, selected),
            );
          } else {
            yield* program.pipe(
              Effect.provide(NativeReadableFileVersionsTest),
              Effect.provideService(FileSystem.FileSystem, selected),
            );
          }
        }),
      ).pipe(Effect.provide(NativePlatformTest)),
  );
}

it.effect("readers share raw syntax by grammar and keep independent answers and failures", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
    const state = WorkspaceStateTest({
      scope: "project",
      projectRoot: decodeAbsolutePathSync(root),
      allowUninitialized: true,
    }).pipe(
      Layer.provide(WorkspaceFileWriteLocksLive),
      Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: root } }))),
    );
    const header = "name: review\ndescription: Review changes\nmetadata: { mode: local }\n";
    const doc = (raw: string, body: string) => `---\n${raw}---\n${body}`;
    const invalid = "name: [\n";
    const rawJson = '{"test":"original"}';
    const yaml = vi.spyOn(YAML, "parse");
    const json = vi.spyOn(JSON, "parse");
    const calls = (raw: string) => yaml.mock.calls.filter(([input]) => input === raw).length;
    try {
      yield* workspaceQuery(
        Effect.gen(function* () {
          const [metadata, skill, parsed, first] = yield* Effect.all(
            [
              readSkillMetadata(doc(header, "body one")),
              readSkillMd(doc(header, "body two"), "review"),
              parseFrontmatterEffect(doc(header, "body three")),
              readManifestJsonSyntax(rawJson),
            ],
            { concurrency: 4 },
          );
          expect(metadata.name).toBe("review");
          expect(Option.isSome(skill)).toBe(true);
          expect(parsed.body).toBe("body three");
          if (typeof metadata.metadata === "object" && metadata.metadata !== null)
            Reflect.set(metadata.metadata, "mode", "modified");
          if (typeof first === "object" && first !== null) Reflect.set(first, "test", "modified");
          expect((yield* readSkillMetadata(doc(header, "later"))).metadata).toEqual({
            mode: "local",
          });
          expect(yield* readManifestJsonSyntax(rawJson)).toEqual({ test: "original" });
          expect(json.mock.calls.filter(([text]) => text === rawJson)).toHaveLength(1);
          expect(calls(header)).toBe(1);
          expect(yield* readSkillMetadata(doc(invalid, ""))).toEqual({});
          expect(yield* Effect.flip(parseFrontmatterEffect(doc(invalid, "")))).toMatchObject({
            _tag: "FrontmatterParseFailure",
          });
          expect(calls(invalid)).toBe(1);
          const path = yield* Path.Path;
          const manifest = path.join(root, "skill.json");
          const markdown = path.join(root, "SKILL.md");
          yield* fs.writeFileString(manifest, rawJson);
          yield* fs.writeFileString(markdown, doc(header, "verified body"));
          const grammarReads: string[] = [];
          const readCurrent = Effect.gen(function* () {
            const source = yield* FileSystem.FileSystem;
            const json = yield* source.readFileString(manifest);
            const md = yield* source.readFileString(markdown);
            grammarReads.push(json, md);
            return [
              yield* readManifestJsonSyntax(json),
              (yield* readSkillMetadata(md)).description,
            ];
          });
          const readPublished = verifyWorkspaceRead(readCurrent);
          expect(yield* withLiveWorkspaceObservations(readCurrent)).toEqual([
            { test: "original" },
            "Review changes",
          ]);
          const verifiedHeader = calls(header);
          expect(yield* readPublished).toEqual([{ test: "original" }, "Review changes"]);
          expect(calls(header)).toBe(verifiedHeader);
          expect(json.mock.calls.filter(([text]) => text === rawJson)).toHaveLength(1);
          const replacement = '{"test":"replaced"}';
          yield* fs.writeFileString(manifest, replacement);
          const changed = header.replace("Review changes", "Review edits");
          yield* fs.writeFileString(markdown, doc(changed, "changed body"));
          expect(yield* readPublished).toEqual([{ test: "replaced" }, "Review edits"]);
          expect(grammarReads).toEqual([
            rawJson,
            doc(header, "verified body"),
            rawJson,
            doc(header, "verified body"),
            replacement,
            doc(changed, "changed body"),
          ]);
          expect(json.mock.calls.filter(([text]) => text === replacement)).toHaveLength(1);
          expect(
            (yield* verifyWorkspaceRead(readSkillMetadata(doc(changed, "")))).description,
          ).toBe("Review edits");
          expect(calls(changed)).toBe(1);
          expect((yield* verifyWorkspaceRead(readSkillMetadata(doc(header, "")))).name).toBe(
            "review",
          );
          expect(calls(header)).toBe(verifiedHeader + 1);
        }),
      ).pipe(Effect.provide(state));
    } finally {
      json.mockRestore();
      yaml.mockRestore();
    }
  }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect(
  "selected grammars keep interleaved files distinct and a private staging port owns its decoded input",
  () =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const selected = path.join(root, "manifest.json");
      const other = path.join(root, "other.json");
      const initial = '{"example":"first"}';
      const alternate = '{"example":"other"}';
      const edit = '{"example":"later"}';
      yield* host.writeFileString(selected, initial);
      yield* host.writeFileString(other, alternate);
      const reads: string[] = [];
      const counted = FileSystem.make({
        ...host,
        readFile: (file) =>
          host.readFile(file).pipe(
            Effect.tap((bytes) =>
              Effect.sync(() => {
                if (file === selected || file === other)
                  reads.push(new TextDecoder().decode(bytes));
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
          ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: root } })),
        ),
      );
      const spy = yield* Effect.acquireRelease(
        Effect.sync(() => vi.spyOn(JSON, "parse")),
        (s) => Effect.sync(() => s.mockRestore()),
      );
      const parses = (value: string) => spy.mock.calls.filter(([text]) => text === value).length;
      const read = (file: string) =>
        Effect.flatMap(FileSystem.FileSystem, (fs) =>
          fs.readFileString(file).pipe(Effect.flatMap((raw) => readManifestJsonSyntax(raw, file))),
        );
      yield* Effect.gen(function* () {
        expect(yield* workspaceQuery(read(selected))).toEqual({ example: "first" });
        expect(yield* workspaceQuery(read(other))).toEqual({ example: "other" });
        expect(yield* verifyWorkspaceRead(read(selected))).toEqual({ example: "first" });
        expect(parses(initial)).toBe(1);
        const operations = yield* WorkspaceOperations;
        const stage = operations.stagePackage(
          (dir) =>
            Effect.gen(function* () {
              // Package staging selects source bytes through its own live port.
              // Only their immutable grammar result is shared with workspace selection.
              expect(yield* read(selected)).toEqual({ example: "first" });
              const port = yield* FileSystem.FileSystem;
              const file = path.join(dir, "manifest.json");
              yield* port.writeFileString(file, initial);
              const first = yield* read(file);
              if (first && typeof first === "object")
                Reflect.set(first, "example", "changed result");
              expect(yield* read(file)).toEqual({ example: "first" });
              yield* port.writeFileString(file, edit);
              expect(yield* read(file)).toEqual({ example: "later" });
            }),
          (error) => error,
        );
        yield* stage;
        expect(parses(initial)).toBe(2);
        yield* stage;
        expect(parses(initial)).toBe(3);
        expect(parses(edit)).toBe(2);
        yield* host.writeFileString(selected, edit);
        expect(yield* verifyWorkspaceRead(read(selected))).toEqual({ example: "later" });
        expect(parses(edit)).toBe(3);
        expect(reads).toEqual([initial, alternate, initial, initial, initial, edit]);
        // A second native file now selects identical bytes. Its read remains independent.
        yield* host.writeFileString(other, edit);
        expect(yield* verifyWorkspaceRead(read(other))).toEqual({ example: "later" });
        expect(reads.at(-1)).toBe(edit);
        expect(parses(edit)).toBe(3);
        // No selected source refers to its previous text any longer.
        yield* host.writeFileString(other, alternate);
        expect(yield* verifyWorkspaceRead(read(other))).toEqual({ example: "other" });
        expect(parses(alternate)).toBe(2);
      }).pipe(Effect.provide(state), Effect.provideService(FileSystem.FileSystem, counted));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect(
  "a feature reads package integrity and change status with one directory walk per query",
  () =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const packageRoot = path.join(root, "package");
      const file = path.join(packageRoot, "body");
      yield* host.makeDirectory(packageRoot);
      yield* host.writeFileString(file, "first");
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
      const observed = { listings: 0, entries: 0, bodies: 0 };
      const port = FileSystem.make({
        ...host,
        readDirectory: (target, options) =>
          Effect.suspend(() => {
            if (target === packageRoot) observed.listings++;
            return host.readDirectory(target, options);
          }),
        lstat: (target) =>
          Effect.suspend(() => {
            if (target === file) observed.entries++;
            return host.lstat(target);
          }),
        readFile: (target) =>
          Effect.suspend(() => {
            if (target === file) observed.bodies++;
            return host.readFile(target);
          }),
      });
      const integrity = observeMaterializedTreeIntegrity(packageRoot);
      const changeStatus = observePackageContentHash(packageRoot);
      const feature = workspaceQuery(Effect.all({ integrity, changeStatus }, { concurrency: 2 }));
      yield* Effect.gen(function* () {
        expect(observed).toEqual({ listings: 0, entries: 0, bodies: 0 });
        const single = yield* workspaceQuery(integrity);
        expect(observed).toEqual({ listings: 1, entries: 1, bodies: 1 });
        const first = yield* feature;
        expect(first.integrity).toBe(single);
        expect(observed).toEqual({ listings: 2, entries: 2, bodies: 2 });
        yield* host.writeFileString(file, "other");
        const second = yield* feature;
        expect(second.integrity).not.toBe(first.integrity);
        expect(second.changeStatus).not.toBe(first.changeStatus);
        expect(observed).toEqual({ listings: 3, entries: 3, bodies: 3 });
      }).pipe(Effect.provideService(FileSystem.FileSystem, port), Effect.provide(state));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
