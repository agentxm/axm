import { realpath, rename, symlink } from "node:fs/promises";
import * as PlatformError from "effect/PlatformError";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import {
  NativeLocationError,
  CanonicalNativePath,
  assertNativeMutationWithinRoots,
  captureContainerIdentity,
  readContainerReceipts,
  updateContainerReceipts,
  updateContainerReceiptsSequence,
  type ContainerIdentity,
  type ContainerReceipt,
} from "./index.js";
import { recordingReceipt } from "./testing.js";
import { admitDirectoryCreation } from "./container-receipts.js";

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
  it.effect(
    "a live ordinary container supplies the spelling of its root and rejects a redirected parent on the next capture",
    () =>
      withNodeFileSystem(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem,
            path = yield* Path.Path;
          const tmp = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
          const root = path.join(tmp, "owner"),
            parent = path.join(root, "native"),
            target = path.join(parent, "entry");
          const outside = path.join(tmp, "outside");
          yield* fs.makeDirectory(parent, { recursive: true });
          yield* fs.makeDirectory(outside);
          yield* fs.writeFileString(target, "observed");
          yield* fs.writeFileString(path.join(outside, "entry"), "foreign");
          const lookedUp: string[] = [];
          const canonical = (file: string) =>
            Effect.tryPromise({
              try: () => {
                lookedUp.push(file);
                return realpath(file);
              },
              catch: (cause) =>
                new NativeLocationError({ target: file, reason: "unreadable", cause }),
            });
          const capture = (qualified: boolean) =>
            captureContainerIdentity({ nativeRoot: root, target }).pipe(
              Effect.provideService(
                CanonicalNativePath,
                Object.assign((file: string) => canonical(file), {
                  fileSystem: fs,
                  ...(qualified ? { spellsAncestors: true as const } : {}),
                }),
              ),
            );
          const reference = yield* capture(false);
          expect(lookedUp.splice(0).filter((file) => file === root)).toHaveLength(1);
          expect(yield* capture(true)).toEqual(reference);
          expect(lookedUp.splice(0).filter((file) => file === root)).toHaveLength(0);
          yield* fs.writeFileString(target + "-other", "observed");
          yield* fs.rename(target + "-other", target);
          expect((yield* capture(true)).entry.inode).not.toBe(reference.entry.inode);
          yield* fs.rename(parent, parent + "-original");
          yield* fs.symlink(outside, parent);
          expect(yield* capture(true).pipe(Effect.flip)).toMatchObject({ reason: "escape" });
          expect(yield* fs.readFileString(target)).toBe("foreign");
        }),
      ),
  );

  it.effect(
    "a parent moved with its root after child selection invalidates directory admission",
    () =>
      withNodeFileSystem(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem,
            path = yield* Path.Path;
          const temp = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
          const enclosing = path.join(temp, "original");
          const moved = path.join(temp, "moved");
          const root = path.join(enclosing, "workspace"),
            parent = path.join(root, "parent");
          const target = path.join(parent, "child");
          yield* fs.makeDirectory(parent, { recursive: true });
          yield* fs.writeFileString(path.join(parent, "existing"), "preserve");
          const expected = yield* captureContainerIdentity({ nativeRoot: root, target: parent });
          let redirected = false;
          const canonical = Object.assign(
            (name: string) =>
              Effect.tryPromise({
                try: async () => {
                  // The exclusive mkdir selects a child name under this physical parent.
                  const physical = await realpath(name);
                  if (!redirected && name === parent && physical === parent) {
                    redirected = true;
                    await rename(enclosing, moved);
                    await symlink(moved, enclosing);
                  }
                  return physical;
                },
                catch: (cause) =>
                  new NativeLocationError({ target: name, reason: "unreadable", cause }),
              }),
            { fileSystem: fs, spellsAncestors: true as const },
          );
          const admitted = yield* admitDirectoryCreation(target, root, root, expected).pipe(
            Effect.provideService(CanonicalNativePath, canonical),
            Effect.result,
          );
          expect(redirected).toBe(true);
          expect(yield* fs.readLink(enclosing)).toBe(moved);
          expect(yield* fs.realPath(parent)).toBe(path.join(moved, "workspace", "parent"));
          expect(yield* fs.readFileString(path.join(parent, "existing"))).toBe("preserve");
          expect(admitted).toMatchObject({ _tag: "Failure", failure: { reason: "escape" } });
          expect(String(Option.getOrUndefined((yield* fs.stat(root)).ino))).toBe(
            expected.root.identity.inode,
          );
          expect(String(Option.getOrUndefined((yield* fs.stat(parent)).ino))).toBe(
            expected.entry.inode,
          );
          expect(yield* fs.exists(target)).toBe(false);
        }),
      ),
  );

  it.effect(
    "a parent receipt reuses only its current child admission on the same native port and refuses a redirected parent",
    () =>
      withNodeFileSystem(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem,
            path = yield* Path.Path;
          const temp = yield* fs
            .makeTempDirectoryScoped()
            .pipe(Effect.flatMap((file) => fs.realPath(file)));
          const root = path.join(temp, "root"),
            parent = path.join(root, "native"),
            foreign = path.join(temp, "foreign");
          yield* fs.makeDirectory(parent, { recursive: true });
          yield* fs.makeDirectory(foreign);
          const calls: string[] = [];
          const canonical = Object.assign(
            (target: string) =>
              Effect.tryPromise({
                try: () => {
                  calls.push(target);
                  return realpath(target);
                },
                catch: (cause) => new NativeLocationError({ target, reason: "unreadable", cause }),
              }),
            { fileSystem: fs },
          );
          yield* Effect.gen(function* () {
            const admission = yield* assertNativeMutationWithinRoots(
              [root],
              path.join(parent, "file"),
              "entry",
              root,
            );
            const capture = { nativeRoot: root, ownerRoot: root, target: parent };
            calls.length = 0;
            const observed = yield* captureContainerIdentity(capture, admission);
            expect(calls.filter((file) => file === root)).toHaveLength(0);
            const independent = yield* captureContainerIdentity(capture);
            expect(independent).toEqual(observed);
            expect(calls.filter((file) => file === root)).toHaveLength(1);
            const denied: FileSystem.FileSystem = {
              ...fs,
              realPath: (file) =>
                file === root
                  ? Effect.fail(
                      PlatformError.systemError({
                        _tag: "PermissionDenied",
                        module: "FileSystem",
                        method: "realPath",
                        pathOrDescriptor: file,
                      }),
                    )
                  : fs.realPath(file),
            };
            const refused = yield* captureContainerIdentity(capture, admission).pipe(
              Effect.provideService(FileSystem.FileSystem, denied),
              Effect.flip,
            );
            expect(refused.reason).toBe("unreadable");
            yield* fs.rename(parent, parent + ".prior");
            yield* fs.symlink(foreign, parent);
            const moved = yield* captureContainerIdentity(capture, admission).pipe(Effect.flip);
            expect(moved.reason).toBe("escape");
          }).pipe(Effect.provideService(CanonicalNativePath, canonical));
        }),
      ),
  );
  it.effect(
    "a locked receipt rechecks the ordinary leaf and resolves changed, foreign-port and unadmitted entries independently",
    () =>
      withNodeFileSystem(
        Effect.gen(function* () {
          const { fs, path, workspaceDir, store, mutation, receipt } = yield* storeFixture;
          const text = '{"version":1,"entries":[],"createdDirectories":[]}';
          yield* fs.makeDirectory(workspaceDir);
          yield* fs.writeFileString(store, text);
          const calls: string[] = [];
          const port = FileSystem.make({
            ...fs,
            lstat: (file) =>
              Effect.suspend(() => {
                if (file === store) calls.push("lstat");
                return fs.lstat(file);
              }),
          });
          const canonical = Object.assign(
            (file: string) =>
              Effect.tryPromise({
                try: () => {
                  if (file === store) calls.push("realpath");
                  return realpath(file);
                },
                catch: (cause) =>
                  new NativeLocationError({ target: file, reason: "unreadable", cause }),
              }),
            { fileSystem: port },
          );
          const inspect = updateContainerReceipts(workspaceDir, (entries) => entries, mutation);
          yield* Effect.gen(function* () {
            calls.length = 0;
            yield* inspect;
            expect(calls).toEqual(["lstat"]);
            calls.length = 0;
            yield* readContainerReceipts(workspaceDir);
            expect(calls).toEqual(["lstat"]);
            const denied = FileSystem.make({
              ...fs,
              lstat: (file) =>
                file === store
                  ? Effect.fail(
                      PlatformError.systemError({
                        _tag: "PermissionDenied",
                        module: "FileSystem",
                        method: "lstat",
                        pathOrDescriptor: file,
                      }),
                    )
                  : fs.lstat(file),
            });
            const failure = yield* inspect.pipe(
              Effect.provideService(FileSystem.FileSystem, denied),
              Effect.flip,
            );
            expect(failure.reason).toBe("unreadable");
            const moved = path.join(workspaceDir, "foreign");
            yield* fs.rename(store, moved);
            const fresh = JSON.stringify({
              version: 1,
              entries: [receipt("replacement")],
              createdDirectories: [],
            });
            yield* fs.writeFileString(store, fresh);
            const replaced = yield* readContainerReceipts(workspaceDir);
            expect(replaced.entries.map((entry) => entry.unit)).toEqual(["replacement"]);
            yield* inspect;
            expect(yield* fs.readFileString(store)).toBe(fresh);
            yield* fs.remove(store);
            yield* fs.symlink(moved, store);
            const changed = yield* inspect.pipe(Effect.flip);
            expect(changed.cause).toBe("receipt-file-not-ordinary");
            expect(yield* fs.readFileString(moved)).toBe(text);
          }).pipe(
            Effect.provideService(FileSystem.FileSystem, port),
            Effect.provideService(CanonicalNativePath, canonical),
          );
        }),
      ),
  );
  it.effect(
    "a missing receipt lookup distinguishes a missing directory, a dangling parent and a constrained redirected spelling",
    () =>
      withNodeFileSystem(
        Effect.gen(function* () {
          const { fs, path, root, workspaceDir, store, receipt } = yield* storeFixture;
          const lookup = yield* readContainerReceipts(workspaceDir);
          expect(lookup.entries).toEqual([]);
          const broken = path.join(root, "broken");
          yield* fs.symlink(path.join(root, "missing"), broken);
          expect(yield* readContainerReceipts(broken).pipe(Effect.flip)).toMatchObject({
            reason: "dangling-ancestor",
          });
          yield* fs.makeDirectory(workspaceDir);
          yield* fs.writeFileString(
            store,
            JSON.stringify({ version: 1, entries: [receipt("selected")], createdDirectories: [] }),
          );
          const alias = path.join(root, "alias");
          yield* fs.symlink(workspaceDir, alias);
          const logical = path.join(alias, path.basename(store));
          const lookups: string[] = [];
          const constrained: FileSystem.FileSystem = {
            ...fs,
            lstat: (file) =>
              Effect.suspend(() => {
                if (file === store || file === logical) lookups.push(file);
                return file === logical
                  ? Effect.fail(
                      PlatformError.systemError({
                        _tag: "NotFound",
                        module: "FileSystem",
                        method: "lstat",
                        pathOrDescriptor: file,
                      }),
                    )
                  : fs.lstat(file);
              }),
          };
          const actual = yield* readContainerReceipts(alias).pipe(
            Effect.provideService(FileSystem.FileSystem, constrained),
          );
          expect(actual.entries.map((entry) => entry.unit)).toEqual(["selected"]);
          expect(lookups).toEqual([logical, store]);
        }),
      ),
  );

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
        const observed: string[][] = [];
        const counted = changes.map((change): ReceiptChange => (entries) => {
          observed.push(entries.map((entry) => entry.unit));
          return change(entries);
        });
        yield* updateContainerReceiptsSequence(workspaceDir, counted, composed.mutation);
        expect(observed).toEqual([
          ["a", "b", "c", "d"],
          ["b", "c", "d"],
          ["c", "d"],
        ]);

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
