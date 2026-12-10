import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Layer from "effect/Layer";
import { NativePlatformTest, NativeReadableFileVersionsTest } from "../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";
import { WorkspaceStateTest } from "../workspace-state/testing.js";
import { createHash, hash } from "node:crypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Option from "effect/Option";
import { vi } from "vitest";
import {
  admittedFileContent,
  digestPublishedText,
  readNativeTextUnderWriteLock,
  withTransactionObservations,
} from "../locations/index.js";
import { decideOutputDeletion } from "./deletion-guard.js";
vi.mock("node:crypto", { spy: true });
import { describe, expect, it } from "@effect/vitest";
import { ProjectionDigestSchema, verifyWorkspaceRead } from "../workspace-state/index.js";
import { projectionIsCurrent, projectionOutputDigest } from "./generation.js";

describe("projection currency", () => {
  it("treats a recorded current generation as stale once its output is absent", () => {
    const gen = ProjectionDigestSchema.make(`sha256:${"a".repeat(64)}`);
    const output = ProjectionDigestSchema.make(`sha256:${"c".repeat(64)}`);
    expect(
      projectionIsCurrent(Option.some({ row: { gen, output }, stale: false }), gen, false),
    ).toBe(false);
  });
});

it.effect("the projection row uses the published SHA only for the same file, bytes and port", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped();
    const file = path.join(root, "reviewer.md");
    const other = path.join(root, "auditor.md");
    const source = "Native reviewer λ\n";
    const replacement = "Changed reviewer λ\n";
    yield* fs.writeFileString(file, source);
    yield* fs.writeFileString(other, source);
    const calls = () =>
      vi.mocked(createHash).mock.calls.filter(([algorithm]) => algorithm === "sha256").length;
    const actual = (name: string, fileSystem = fs) =>
      Effect.gen(function* () {
        const bytes = yield* fileSystem.readFileString(name);
        return yield* projectionOutputDigest(bytes, { fileSystem, path: name });
      });
    const before = calls();
    yield* withTransactionObservations(
      {},
      Effect.gen(function* () {
        yield* digestPublishedText(fs, file, yield* fs.readFileString(file));
        expect(calls()).toBe(before + 1);
        expect(yield* actual(file)).toBe("sha256:" + hash("sha256", source));
        expect(calls()).toBe(before + 1);
        expect(yield* actual(other)).toBe(yield* actual(file, { ...fs }));
        expect(calls()).toBe(before + 3);
        yield* fs.writeFileString(file, replacement);
        expect(yield* actual(file)).toBe("sha256:" + hash("sha256", replacement));
        expect(calls()).toBe(before + 4);
      }),
    );
    yield* fs.writeFileString(file, source);
    expect(yield* actual(file)).toBe("sha256:" + hash("sha256", source));
    expect(calls()).toBe(before + 5);
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  "a fresh projection read uses only its own live publication and hashes an external replacement",
  () =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const file = path.join(root, "output.md");
      const original = "published reviewer output";
      const replacement = "foreign reviewer revision";
      yield* host.writeFileString(file, original);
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
      const observed: string[] = [];
      const counted = FileSystem.make({
        ...host,
        readFile: (name) =>
          host.readFile(name).pipe(
            Effect.tap((bytes) =>
              Effect.sync(() => {
                if (name === file) observed.push(new TextDecoder().decode(bytes));
              }),
            ),
          ),
      });
      const calls = () =>
        vi.mocked(createHash).mock.calls.filter(([algorithm]) => algorithm === "sha256").length;
      yield* withTransactionObservations(
        {},
        Effect.gen(function* () {
          const named = yield* digestPublishedText(counted, file, original);
          const initial = calls();
          const inspect = Effect.gen(function* () {
            const port = yield* FileSystem.FileSystem;
            return yield* projectionOutputDigest(yield* port.readFileString(file), {
              fileSystem: port,
              path: file,
            });
          });
          expect(yield* verifyWorkspaceRead(inspect)).toBe("sha256:" + named);
          expect(calls()).toBe(initial);
          yield* host.writeFileString(file, replacement);
          expect(yield* verifyWorkspaceRead(inspect)).toBe("sha256:" + hash("sha256", replacement));
          expect(calls()).toBe(initial + 1);
          expect(observed).toEqual([original, replacement]);
        }),
      ).pipe(Effect.provide(state), Effect.provideService(FileSystem.FileSystem, counted));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect(
  "the Subagent deletion guard and rollback share only the same native file's exact UTF-8 digest",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const file = path.join(root, "reviewer.md");
      const text = "original λ";
      const output = ProjectionDigestSchema.make("sha256:" + hash("sha256", text));
      const recorded = Option.some({ row: { gen: output, output }, stale: false });
      const calls = () =>
        vi.mocked(createHash).mock.calls.filter(([algorithm]) => algorithm === "sha256").length;
      const decide = (bytes: string, port = fs) =>
        decideOutputDeletion({
          bytes: Option.some(bytes),
          source: { fileSystem: port, path: file },
          recorded,
          expectedRender: Option.none(),
          discardModified: false,
        });
      yield* withTransactionObservations(
        {},
        Effect.gen(function* () {
          yield* fs.writeFileString(file, text);
          const native = yield* readNativeTextUnderWriteLock(fs, file);
          const before = calls();
          expect((yield* decide(native))._tag).toBe("delete");
          const admitted = Option.getOrThrow(yield* admittedFileContent(fs, file));
          expect(yield* admitted.sha256).toBe(hash("sha256", text));
          expect(calls()).toBe(before + 1);
          expect((yield* decide(native, { ...fs }))._tag).toBe("delete");
          expect(calls()).toBe(before + 2);
          const binary = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(text)]);
          yield* fs.writeFile(file, binary);
          const decoded = yield* readNativeTextUnderWriteLock(fs, file);
          expect(decoded).toBe(text);
          expect((yield* decide(decoded))._tag).toBe("delete");
          const replacement = Option.getOrThrow(yield* admittedFileContent(fs, file));
          expect(yield* replacement.sha256).toBe(hash("sha256", binary));
          expect(calls()).toBe(before + 4);
          yield* fs.writeFileString(file, "foreign bytes");
          expect(yield* decide(yield* readNativeTextUnderWriteLock(fs, file))).toEqual({
            _tag: "retain",
            reason: "modified",
          });
        }),
      );
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.provideMerge(NativeReadableFileVersionsTest, NativePlatformTest)),
    ),
);
