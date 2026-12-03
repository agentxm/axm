import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import {
  NativeLocationError,
  captureContainerIdentity,
  readContainerReceipts,
  updateContainerReceipts,
  updateContainerReceiptsSequence,
  type ContainerIdentity,
  type ContainerReceipt,
} from "./index.js";
import { recordingReceipt } from "./testing.js";

const withNodeFileSystem = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.scoped, Effect.provide(NodeServices.layer));

const storeFixture = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
  const workspaceDir = path.join(root, ".axm");
  const store = path.join(workspaceDir, "projection-containers.json");
  const native = path.join(root, "native.json");
  yield* fs.writeFileString(native, "{}");
  const identity = yield* captureContainerIdentity({ nativeRoot: root, target: native });
  const receipt = (unit: string): ContainerReceipt => ({ unit, kind: "inserted-key", identity });
  const written: Array<{
    readonly target: string;
    readonly contents: string;
    readonly prior: Option.Option<string> | undefined;
  }> = [];
  const mutation = {
    withLock: <A, E, R>(_target: string, effect: Effect.Effect<A, E, R>) => effect,
    createDirectory: (directory: string) => fs.makeDirectory(directory).pipe(Effect.as(true)),
    write: (target: string, contents: string, prior?: { readonly text: Option.Option<string> }) =>
      Effect.sync(() => {
        written.push({ target, contents, prior: prior?.text });
      }).pipe(Effect.andThen(fs.writeFileString(target, contents))),
    retire: (target: string) => fs.remove(target),
  };
  return { fs, path, root, workspaceDir, store, receipt, written, mutation };
});

describe("container receipt store updates", () => {
  it.effect("hands the writer exactly the text it read under the lock", () =>
    withNodeFileSystem(
      Effect.gen(function* () {
        const { fs, workspaceDir, store, receipt, written, mutation } = yield* storeFixture;
        yield* fs.makeDirectory(workspaceDir);
        yield* updateContainerReceipts(workspaceDir, recordingReceipt(receipt("first")), mutation);
        expect(written.map(({ prior }) => prior)).toEqual([Option.none()]);
        const onDisk = yield* fs.readFileString(store);
        yield* updateContainerReceipts(workspaceDir, recordingReceipt(receipt("second")), mutation);
        expect(written.map(({ prior }) => prior)).toEqual([Option.none(), Option.some(onDisk)]);
      }),
    ),
  );

  it.effect("still refuses a store parent replaced while the store directory is created", () =>
    withNodeFileSystem(
      Effect.gen(function* () {
        const { fs, path, root, receipt, mutation } = yield* storeFixture;
        const owner = path.join(root, "workspace");
        const workspaceDir = path.join(owner, ".axm");
        yield* fs.makeDirectory(owner);
        const replacing = {
          ...mutation,
          createDirectory: (directory: string) =>
            Effect.gen(function* () {
              yield* fs.rename(owner, path.join(root, "replaced-workspace"));
              yield* fs.makeDirectory(owner);
              yield* fs.makeDirectory(directory);
              return true;
            }),
        };
        const refused = yield* updateContainerReceipts(
          workspaceDir,
          recordingReceipt(receipt("first")),
          replacing,
        ).pipe(Effect.flip);
        expect(refused).toBeInstanceOf(NativeLocationError);
        expect(refused).toMatchObject({ cause: "receipt-store-parent-changed" });
        expect((yield* readContainerReceipts(workspaceDir)).entries).toEqual([]);
      }),
    ),
  );
});

type ReceiptChange = (entries: ReadonlyArray<ContainerReceipt>) => ReadonlyArray<ContainerReceipt>;

/** A stub mutation that logs every lock, write, and retirement in call order. */
const loggingMutation = (
  fs: FileSystem.FileSystem,
  inherited: ReadonlyArray<ContainerIdentity> = [],
) => {
  const events: Array<
    | { readonly kind: "lock"; readonly target: string }
    | {
        readonly kind: "write";
        readonly target: string;
        readonly contents: string;
        readonly prior: Option.Option<string>;
      }
    | { readonly kind: "retire"; readonly target: string }
  > = [];
  const mutation = {
    inheritedDirectories: Effect.succeed(inherited),
    withLock: <A, E, R>(target: string, effect: Effect.Effect<A, E, R>) =>
      Effect.sync(() => {
        events.push({ kind: "lock", target });
      }).pipe(Effect.andThen(effect)),
    createDirectory: (directory: string) => fs.makeDirectory(directory).pipe(Effect.as(true)),
    write: (target: string, contents: string, prior: { readonly text: Option.Option<string> }) =>
      Effect.sync(() => {
        events.push({ kind: "write", target, contents, prior: prior.text });
      }).pipe(Effect.andThen(fs.writeFileString(target, contents))),
    retire: (target: string) =>
      Effect.sync(() => {
        events.push({ kind: "retire", target });
      }).pipe(Effect.andThen(fs.remove(target, { recursive: true }))),
  };
  return { events, mutation };
};

const withoutUnit =
  (unit: string): ReceiptChange =>
  (entries) =>
    entries.filter((entry) => entry.unit !== unit);

describe("container receipt store update sequences", () => {
  const sequenceFixture = Effect.gen(function* () {
    const fixture = yield* storeFixture;
    const { fs, path, root, workspaceDir, receipt, mutation } = fixture;
    yield* fs.makeDirectory(workspaceDir);
    const created = path.join(root, "created");
    yield* fs.makeDirectory(created);
    const createdIdentity = yield* captureContainerIdentity({
      nativeRoot: root,
      ownerRoot: root,
      target: created,
    });
    const seed = (units: ReadonlyArray<string>) =>
      updateContainerReceipts(workspaceDir, () => units.map((unit) => receipt(unit)), mutation);
    return { ...fixture, created, createdIdentity, seed };
  });

  it.effect("applies K changes under one lock and one write when the store stays", () =>
    withNodeFileSystem(
      Effect.gen(function* () {
        const { fs, workspaceDir, store, seed } = yield* sequenceFixture;
        const changes = ["a", "b", "c"].map(withoutUnit);

        yield* seed(["a", "b", "c", "d"]);
        const separate = loggingMutation(fs);
        for (const change of changes)
          yield* updateContainerReceipts(workspaceDir, change, separate.mutation);
        const separateResult = yield* fs.readFileString(store);

        yield* seed(["a", "b", "c", "d"]);
        const seeded = yield* fs.readFileString(store);
        const composed = loggingMutation(fs);
        yield* updateContainerReceiptsSequence(workspaceDir, changes, composed.mutation);

        // One write of the e0 -> eK result, from the single locked read.
        expect(composed.events).toEqual([
          { kind: "lock", target: store },
          { kind: "write", target: store, contents: separateResult, prior: Option.some(seeded) },
        ]);
        expect(yield* fs.readFileString(store)).toBe(separateResult);
      }),
    ),
  );

  it.effect("ends a store absent at the lock in the state one update per change leaves", () =>
    withNodeFileSystem(
      Effect.gen(function* () {
        const { fs, workspaceDir, store, receipt } = yield* sequenceFixture;
        const withUnit =
          (unit: string): ReceiptChange =>
          (entries) => [...entries, receipt(unit)];
        const changes = [withUnit("a"), withUnit("b"), withoutUnit("a")];
        const separate = loggingMutation(fs);
        for (const change of changes)
          yield* updateContainerReceipts(workspaceDir, change, separate.mutation);
        const separateResult = yield* fs.readFileString(store);

        yield* fs.remove(store);
        yield* updateContainerReceiptsSequence(workspaceDir, changes, loggingMutation(fs).mutation);
        expect(yield* fs.readFileString(store)).toBe(separateResult);
      }),
    ),
  );

  it.effect("publishes the last non-empty state before retiring a store that ends empty", () =>
    withNodeFileSystem(
      Effect.gen(function* () {
        const { fs, workspaceDir, store, created, createdIdentity, seed } = yield* sequenceFixture;
        const changes = ["a", "b", "c"].map(withoutUnit);
        yield* seed(["a", "b", "c"]);
        const seeded = yield* fs.readFileString(store);
        const composed = loggingMutation(fs, [createdIdentity]);
        yield* updateContainerReceiptsSequence(workspaceDir, changes, composed.mutation);
        const intermediate = composed.events[1];
        expect(composed.events.map(({ kind }) => kind)).toEqual([
          "lock",
          "write",
          "retire",
          "retire",
        ]);
        expect(intermediate).toMatchObject({
          kind: "write",
          target: store,
          prior: Option.some(seeded),
        });
        expect(
          intermediate?.kind === "write" ? JSON.parse(intermediate.contents) : undefined,
        ).toMatchObject({
          entries: [{ unit: "c" }],
          createdDirectories: [{ physicalPath: createdIdentity.physicalPath }],
        });
        // The re-read store names the inherited directory, which retires after the store.
        expect(composed.events.slice(2)).toEqual([
          { kind: "retire", target: store },
          { kind: "retire", target: created },
        ]);
        expect(yield* fs.exists(store)).toBe(false);
      }),
    ),
  );
});

describe("one container identity capture", () => {
  it.effect("identifies a linked container by its referent's followed stat", () =>
    withNodeFileSystem(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const target = path.join(root, "native", "config.json");
        yield* fs.makeDirectory(path.dirname(target));
        yield* fs.writeFileString(target, "{}");
        const link = path.join(root, "link.json");
        yield* fs.symlink(path.join("native", "config.json"), link);
        const identity = yield* captureContainerIdentity({ nativeRoot: root, target: link });
        const referent = yield* fs.stat(target);
        expect(identity.physicalPath).toBe(target);
        expect(identity.entry).toEqual({
          device: referent.dev.toString(),
          inode: String(Option.getOrThrow(referent.ino)),
          birthtime: Option.getOrThrow(referent.birthtime).getTime(),
          mode: referent.mode,
        });
      }),
    ),
  );
});
