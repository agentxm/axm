import { vi } from "vitest";
import * as Layer from "effect/Layer";
import { withTransactionObservations } from "./transaction-observations.js";
import { ReadableFileVersions } from "./file-versions.js";
import { NativeReadableFileVersionsTest } from "./testing.js";
import { stat } from "node:fs/promises";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Semaphore from "effect/Semaphore";

import {
  applyStructuralInverse,
  assertNativeMutationWithinRoots,
  captureContainerIdentity,
  deriveStructuralInverse,
  readContainerReceipts,
  updateContainerReceipts,
  withHeldWorkspaceDocuments,
  verifyContainerIdentity,
  verifiedRuntimeDirectories,
} from "./index.js";
import { forgettingReceipt, recordingReceipt } from "./testing.js";

export const specification = defineSpecification({
  requirement: "workspace/locations/container-receipts-require-continuous-identity",
  title: "Container cleanup receipts require continuing identity and bounded syntax evidence",
  statement:
    "AXM shall use a container receipt for cleanup only while its workspace, parents, entry, and aliases retain the captured identities, and shall store structural inverses without unrelated config content and apply them only to the matching postimage.",
  class: "functional",
  role: "supporting",
  goals: ["workspace-intent-fidelity", "safe-repetition"],
  boundary: "platform",
  boundaryRationale:
    "Temporary files expose real replacement identities and receipt store behavior; digest witnesses exercise exact byte inverses.",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("container receipt continuity", () => {
  it.effect.each([
    "unchanged",
    "child replaced",
    "parent replaced after selection",
    "parent redirected",
  ] as const)(
    "runtime receipt admission checks a current ancestor against its verified descendant: %s",
    (mode) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const runtime = path.join(root, "runtime");
        const scratch = path.join(runtime, "scratch");
        yield* fs.makeDirectory(scratch, { recursive: true });
        const receipt = (target: string) =>
          captureContainerIdentity({ nativeRoot: root, ownerRoot: root, target });
        const parent = yield* receipt(runtime);
        const child = yield* receipt(scratch);
        if (mode === "child replaced") {
          yield* fs.rename(scratch, scratch + "-previous");
          yield* fs.makeDirectory(scratch);
        } else if (mode === "parent redirected") {
          yield* fs.rename(runtime, runtime + "-previous");
          yield* fs.symlink(runtime + "-previous", runtime);
        }
        let swapped = false;
        let ownerStats = 0;
        const checked: FileSystem.FileSystem = {
          ...fs,
          stat: (name) =>
            Effect.suspend(() => {
              if (name === root) ownerStats++;
              return fs.stat(name);
            }),
          lstat: (name) =>
            Effect.gen(function* () {
              if (mode === "parent replaced after selection" && name === scratch && !swapped) {
                swapped = true;
                yield* fs.rename(runtime, runtime + "-previous");
                yield* fs.makeDirectory(scratch, { recursive: true });
              }
              return yield* fs.lstat(name);
            }),
        };
        const admitted = yield* verifiedRuntimeDirectories([parent, child]).pipe(
          Effect.provideService(FileSystem.FileSystem, checked),
        );
        expect(admitted).toEqual(
          mode === "unchanged" ? [parent, child] : mode === "child replaced" ? [parent] : [],
        );
        if (mode === "unchanged") expect(ownerStats).toBe(1);
        if (mode === "parent replaced after selection") expect(swapped).toBe(true);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
  it.effect(
    "verifying an admitted ordinary root rechecks the live leaf and refuses a redirected root",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const base = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const root = path.join(base, "root");
        const file = path.join(root, "receipt");
        yield* fs.makeDirectory(root);
        yield* fs.writeFileString(file, "before");
        const routes: string[] = [];
        const port = FileSystem.make({
          ...fs,
          realPath: (target) =>
            Effect.suspend(() => {
              routes.push(target);
              return fs.realPath(target);
            }),
        });
        const current = { nativeRoot: root, ownerRoot: root, target: file };
        yield* Effect.gen(function* () {
          const saved = yield* captureContainerIdentity(current);
          const admitted = yield* assertNativeMutationWithinRoots([root], file, "content", root);
          routes.length = 0;
          expect(yield* verifyContainerIdentity(saved, current, admitted)).toBe(true);
          expect(routes.filter((target) => target === root)).toHaveLength(0);
          expect(routes).toContain(file);
          routes.length = 0;
          expect(yield* verifyContainerIdentity(saved, current)).toBe(true);
          expect(routes.filter((target) => target === root)).toHaveLength(1);
          const moved = path.join(base, "moved");
          yield* fs.rename(root, moved);
          yield* fs.symlink(moved, root);
          expect(yield* verifyContainerIdentity(saved, current, admitted)).toBe(false);
          expect(yield* fs.readFileString(file)).toBe("before");
        }).pipe(Effect.provideService(FileSystem.FileSystem, port));
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
  it.effect(
    "two readers confirm one receipt version and reject an equal-length corrupt replacement",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const dir = yield* fs.makeTempDirectoryScoped();
        const file = (yield* Path.Path).join(dir, "projection-containers.json");
        const source = '{"version":1,"entries":[],"createdDirectories":[]}';
        const invalid = source.replace('"version":1', '"version":2');
        yield* fs.writeFileString(file, source);
        const reads: string[] = [];
        const observed = FileSystem.make({
          ...fs,
          readFile: (target) =>
            fs.readFile(target).pipe(
              Effect.tap((bytes) =>
                Effect.sync(() => {
                  if (target === file) reads.push(new TextDecoder().decode(bytes));
                }),
              ),
            ),
        });
        const json = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(JSON, "parse")),
          (probe) => Effect.sync(() => probe.mockRestore()),
        );
        const parses = (input: string) => json.mock.calls.filter(([text]) => text === input).length;
        const check = withTransactionObservations(
          {},
          Effect.gen(function* () {
            const versions = yield* ReadableFileVersions;
            const versioned =
              versions !== undefined && (yield* versions.version(file)) !== undefined;
            const results = yield* Effect.all(
              [readContainerReceipts(dir), readContainerReceipts(dir)],
              { concurrency: 2 },
            );
            expect(results).toEqual([
              { version: 1, entries: [], createdDirectories: [] },
              { version: 1, entries: [], createdDirectories: [] },
            ]);
            expect(results[0]).not.toBe(results[1]);
            expect(reads).toEqual(versioned ? [source] : [source, source]);
            expect(parses(source)).toBe(versioned ? 1 : 2);
            yield* fs.writeFileString(file, invalid);
            expect((yield* readContainerReceipts(dir).pipe(Effect.flip)).cause).toBe(
              "invalid-container-receipts",
            );
            expect(reads.at(-1)).toBe(invalid);
            expect(parses(invalid)).toBe(1);
          }),
        );
        yield* check.pipe(
          Effect.provide(
            NativeReadableFileVersionsTest.pipe(
              Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, observed)),
            ),
          ),
        );
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "lease acquisition and its units decode one confirmed receipt and observe replacement and release",
    () =>
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const dir = yield* host.makeTempDirectoryScoped();
        const file = path.join(dir, "projection-containers.json");
        const first = '{"version":1,"entries":[],"createdDirectories":[]}';
        const invalid = first.replace('"version":1', '"version":2');
        yield* host.writeFileString(file, first);
        const reads: string[] = [];
        const counted = FileSystem.make({
          ...host,
          readFile: (f) =>
            host.readFile(f).pipe(
              Effect.tap((bytes) =>
                Effect.sync(() => {
                  if (f === file) reads.push(new TextDecoder().decode(bytes));
                }),
              ),
            ),
        });
        const parse = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(JSON, "parse")),
          (spy) => Effect.sync(() => spy.mockRestore()),
        );
        const parses = (text: string) =>
          parse.mock.calls.filter(([value]) => value === text).length;
        const read = readContainerReceipts(dir);
        yield* Effect.gen(function* () {
          const versions = yield* ReadableFileVersions;
          const supported = versions && (yield* versions.version(file)) !== undefined;
          yield* withHeldWorkspaceDocuments(
            { receipts: file },
            Effect.gen(function* () {
              const acquired = yield* read;
              const unit = yield* withTransactionObservations({}, read);
              expect(unit).toEqual(acquired);
              expect(unit).not.toBe(acquired);
              expect(reads).toEqual(supported ? [first] : [first, first]);
              expect(parses(first)).toBe(supported ? 1 : 2);
              const foreign = FileSystem.make({
                ...host,
                readFile: (f) =>
                  f === file ? Effect.succeed(new TextEncoder().encode(invalid)) : host.readFile(f),
              });
              expect(
                (yield* read.pipe(
                  Effect.provideService(FileSystem.FileSystem, foreign),
                  Effect.flip,
                )).cause,
              ).toBe("invalid-container-receipts");
              const replacement = path.join(dir, "replacement");
              yield* host.writeFileString(replacement, invalid);
              yield* host.rename(replacement, file);
              expect((yield* withTransactionObservations({}, read).pipe(Effect.flip)).cause).toBe(
                "invalid-container-receipts",
              );
              expect(reads.at(-1)).toBe(invalid);
              expect(parses(invalid)).toBe(2);
            }),
          );
          yield* host.writeFileString(file, first);
          const previous = parses(first);
          const last = yield* withHeldWorkspaceDocuments({ receipts: file }, read);
          expect(last.version).toBe(1);
          expect(parses(first)).toBe(previous + 1);
          expect(reads.at(-1)).toBe(first);
        }).pipe(
          Effect.provide(
            NativeReadableFileVersionsTest.pipe(
              Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, counted)),
            ),
          ),
        );
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "one entry observation supplies a self-rooted receipt and a replaced anchor expires it",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const parent = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const root = path.join(parent, "root");
        yield* fs.makeDirectory(root);
        const observed: string[] = [];
        const counted = FileSystem.make({
          ...fs,
          stat: (file) =>
            Effect.suspend(() => {
              if (file === root) observed.push("stat");
              return fs.stat(file);
            }),
          lstat: (file) =>
            Effect.suspend(() => {
              if (file === root) observed.push("lstat");
              return fs.lstat(file);
            }),
        });
        const proof = { nativeRoot: root, target: root };
        const identity = yield* captureContainerIdentity(proof).pipe(
          Effect.provideService(FileSystem.FileSystem, counted),
        );
        expect(identity.root.identity).toEqual(identity.owner.identity);
        expect(identity.entry).toEqual(identity.owner.identity);
        expect(observed).toEqual(["lstat"]);
        yield* fs.rename(root, path.join(parent, "old"));
        yield* fs.makeDirectory(root);
        expect(
          yield* verifyContainerIdentity(identity, proof).pipe(
            Effect.provideService(FileSystem.FileSystem, counted),
          ),
        ).toBe(false);
        expect(observed).toEqual(["lstat", "lstat"]);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("keeps exact inode identity above the safe integer range", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const target = path.join(root, "config.json");
      yield* fs.writeFileString(target, "{}");
      const widened = (read: typeof fs.stat) => (entry: string) =>
        read(entry).pipe(
          Effect.map((info) => ({
            ...info,
            ino: Option.map(info.ino, (inode) => inode + 9007199254740993n),
          })),
        );
      const preciseInodes = { ...fs, stat: widened(fs.stat), lstat: widened(fs.lstat) };
      const context = { nativeRoot: root, target };
      const identity = yield* captureContainerIdentity(context).pipe(
        Effect.provideService(FileSystem.FileSystem, preciseInodes),
      );
      const raw = yield* Effect.promise(() => stat(target, { bigint: true }));
      expect(identity.entry.inode).toBe((raw.ino + 9007199254740993n).toString());
      expect(
        yield* verifyContainerIdentity(identity, context).pipe(
          Effect.provideService(FileSystem.FileSystem, preciseInodes),
        ),
      ).toBe(true);
      yield* fs.rename(target, path.join(root, "original"));
      yield* fs.writeFileString(target, "{}");
      expect(
        yield* verifyContainerIdentity(identity, context).pipe(
          Effect.provideService(FileSystem.FileSystem, preciseInodes),
        ),
      ).toBe(false);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "expires an identical-byte replacement, a parent replacement, and a copied workspace",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const parent = path.join(root, "native");
        const target = path.join(parent, "config.json");
        yield* fs.makeDirectory(parent);
        yield* fs.writeFileString(target, "{}");
        const context = { nativeRoot: root, target };
        const identity = yield* captureContainerIdentity(context);
        expect(yield* verifyContainerIdentity(identity, context)).toBe(true);
        yield* fs.rename(target, path.join(root, "original"));
        yield* fs.writeFileString(target, "{}");
        expect(yield* verifyContainerIdentity(identity, context)).toBe(false);
        yield* fs.remove(target);
        yield* fs.rename(path.join(root, "original"), target);
        expect(yield* verifyContainerIdentity(identity, context)).toBe(true);
        yield* fs.rename(parent, path.join(root, "moved-parent"));
        yield* fs.makeDirectory(parent);
        yield* fs.rename(path.join(root, "moved-parent", "config.json"), target);
        expect(yield* verifyContainerIdentity(identity, context)).toBe(false);
        const copy = yield* fs.makeTempDirectoryScoped();
        yield* fs.copy(root, copy, { overwrite: true });
        expect(
          yield* verifyContainerIdentity(identity, {
            nativeRoot: copy,
            target: path.join(copy, "native", "config.json"),
          }),
        ).toBe(false);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("expires a retargeted alias even when its replacement has the same content", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const target = path.join(root, "native.json");
      const alias = path.join(root, "alias.json");
      yield* fs.writeFileString(target, "{}");
      yield* fs.writeFileString(path.join(root, "replacement.json"), "{}");
      yield* fs.symlink("native.json", alias);
      const context = { nativeRoot: root, target, aliases: [alias] };
      const identity = yield* captureContainerIdentity(context);
      expect(yield* verifyContainerIdentity(identity, context)).toBe(true);
      yield* fs.remove(alias);
      yield* fs.symlink("replacement.json", alias);
      expect(yield* verifyContainerIdentity(identity, context)).toBe(false);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "preserves compact, CRLF, and missing-final-newline baselines without storing foreign values",
    () =>
      Effect.gen(function* () {
        for (const before of ["{}", "{ }", "{\r\n}\r\n", '{"foreign":"keep"}']) {
          const after = before.replace(
            /}\s*$/,
            `${before.includes("foreign") ? "," : ""}"owned":{"value":1}}`,
          );
          const inverse = yield* deriveStructuralInverse(before, after);
          expect(Option.isSome(inverse)).toBe(true);
          if (Option.isNone(inverse)) continue;
          expect(Option.getOrUndefined(yield* applyStructuralInverse(after, inverse.value))).toBe(
            before,
          );
          expect(JSON.stringify(inverse.value)).not.toContain("foreign");
          expect(JSON.stringify(inverse.value)).not.toContain("keep");
          expect(Option.isNone(yield* applyStructuralInverse(`${after}\n`, inverse.value))).toBe(
            true,
          );
        }
        expect(
          Option.isNone(yield* deriveStructuralInverse('{"foreign":1}', '{"foreign":2}')),
        ).toBe(true);
      }),
  );

  it.effect(
    "restores separated formatting spans without persisting comments, keys, or values",
    () =>
      Effect.gen(function* () {
        for (const [before, after] of [
          [
            '{\r\n    "token": "private-token",\r\n    "empty": {}\r\n}',
            '{\n  "token": "private-token",\n  "empty": {"managed":true}\n}\n',
          ],
          [
            "# authored\r\nlockfileVersion: 12\r\npackages: {}\r\nskills: {}",
            "# authored\nlockfileVersion: 12\npackages: {}\nskills:\n  owned:\n    value: true\n",
          ],
          ['{"token":"α😀","list":[]}', '{\n  "token": "α😀",\n  "list": ["managed"]\n}\n'],
        ]) {
          if (before === undefined || after === undefined) continue;
          const inverse = yield* deriveStructuralInverse(before, after);
          expect(Option.isSome(inverse)).toBe(true);
          if (Option.isNone(inverse)) continue;
          expect(Option.getOrUndefined(yield* applyStructuralInverse(after, inverse.value))).toBe(
            before,
          );
          for (const edit of inverse.value.edits) expect(edit.syntax).toMatch(/^[\s{}[\],:]*$/);
          expect(JSON.stringify(inverse.value)).not.toContain("private-token");
          expect(JSON.stringify(inverse.value)).not.toContain("authored");
          expect(Option.isNone(yield* applyStructuralInverse(`${after} `, inverse.value))).toBe(
            true,
          );
        }
      }),
  );

  it.effect("serializes receipt deltas, retires the last row, and refuses corrupt metadata", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const workspaceDir = path.join(root, ".axm");
      const target = path.join(root, "config.json");
      yield* fs.makeDirectory(workspaceDir);
      yield* fs.writeFileString(target, "{}");
      const identity = yield* captureContainerIdentity({ nativeRoot: root, target });
      const semaphore = yield* Semaphore.make(1);
      const mutation = {
        withLock: <A, E, R>(_target: string, effect: Effect.Effect<A, E, R>) =>
          semaphore.withPermits(1)(effect),
        createDirectory: (directory: string) => fs.makeDirectory(directory).pipe(Effect.as(true)),
        write: (file: string, contents: string) => fs.writeFileString(file, contents),
        retire: (file: string) => fs.remove(file),
      };
      yield* Effect.all(
        [
          updateContainerReceipts(
            workspaceDir,
            recordingReceipt({ unit: "first", kind: "inserted-key", identity }),
            mutation,
          ),
          updateContainerReceipts(
            workspaceDir,
            recordingReceipt({ unit: "second", kind: "inserted-key", identity }),
            mutation,
          ),
        ],
        { concurrency: 2 },
      );
      const document = yield* readContainerReceipts(workspaceDir);
      expect(document.entries.map((entry) => entry.unit).sort()).toEqual(["first", "second"]);
      for (const unit of ["first", "second"])
        yield* updateContainerReceipts(
          workspaceDir,
          forgettingReceipt({ unit, physicalPath: identity.physicalPath }),
          mutation,
        );
      const stored = path.join(workspaceDir, "projection-containers.json");
      expect(yield* fs.exists(stored)).toBe(false);
      yield* fs.writeFileString(stored, '{"version":1,"entries":[],"foreign":"preserve"}');
      const refused = yield* updateContainerReceipts(
        workspaceDir,
        recordingReceipt({ unit: "third", kind: "inserted-key", identity }),
        mutation,
      ).pipe(Effect.result);
      expect(refused._tag).toBe("Failure");
      expect(yield* fs.readFileString(stored)).toBe(
        '{"version":1,"entries":[],"foreign":"preserve"}',
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
  it.effect("retires only runtime directories created by the receipt store itself", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const workspaceDir = path.join(root, ".axm");
      const target = path.join(root, "native.json");
      yield* fs.writeFileString(target, "{}");
      const identity = yield* captureContainerIdentity({ nativeRoot: root, target });
      const mutation = {
        withLock: <A, E, R>(_target: string, effect: Effect.Effect<A, E, R>) => effect,
        createDirectory: (directory: string) => fs.makeDirectory(directory).pipe(Effect.as(true)),
        write: (file: string, contents: string) => fs.writeFileString(file, contents),
        retire: (file: string) => fs.remove(file, { recursive: true }),
      };
      yield* updateContainerReceipts(
        workspaceDir,
        recordingReceipt({ unit: "first", kind: "inserted-key", identity }),
        mutation,
      );
      expect((yield* readContainerReceipts(workspaceDir)).createdDirectories).toHaveLength(1);
      yield* updateContainerReceipts(
        workspaceDir,
        forgettingReceipt({ unit: "first", physicalPath: identity.physicalPath }),
        mutation,
      );
      expect(yield* fs.exists(workspaceDir)).toBe(false);
      yield* updateContainerReceipts(
        workspaceDir,
        recordingReceipt({ unit: "second", kind: "inserted-key", identity }),
        mutation,
      );
      yield* fs.writeFileString(path.join(workspaceDir, "foreign"), "retain");
      yield* updateContainerReceipts(
        workspaceDir,
        forgettingReceipt({ unit: "second", physicalPath: identity.physicalPath }),
        mutation,
      );
      expect(yield* fs.readFileString(path.join(workspaceDir, "foreign"))).toBe("retain");
      expect(yield* fs.exists(path.join(workspaceDir, "projection-containers.json"))).toBe(false);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("preserves a recreated runtime directory even with copied receipt bytes", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const workspaceDir = path.join(root, ".axm");
      const original = path.join(root, "original-runtime");
      const target = path.join(root, "native.json");
      yield* fs.writeFileString(target, "{}");
      const identity = yield* captureContainerIdentity({ nativeRoot: root, target });
      const mutation = {
        withLock: <A, E, R>(_target: string, effect: Effect.Effect<A, E, R>) => effect,
        createDirectory: (directory: string) => fs.makeDirectory(directory).pipe(Effect.as(true)),
        write: (file: string, contents: string) => fs.writeFileString(file, contents),
        retire: (file: string) => fs.remove(file, { recursive: true }),
      };
      yield* updateContainerReceipts(
        workspaceDir,
        recordingReceipt({ unit: "first", kind: "inserted-key", identity }),
        mutation,
      );
      yield* fs.rename(workspaceDir, original);
      yield* fs.makeDirectory(workspaceDir);
      yield* fs.copyFile(
        path.join(original, "projection-containers.json"),
        path.join(workspaceDir, "projection-containers.json"),
      );
      yield* updateContainerReceipts(
        workspaceDir,
        forgettingReceipt({ unit: "first", physicalPath: identity.physicalPath }),
        mutation,
      );
      expect(yield* fs.exists(workspaceDir)).toBe(true);
      expect(yield* fs.readDirectory(workspaceDir)).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
