import { runWorkspaceTransaction } from "../settlement/testing.js";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import { NativeWriteAuthority } from "../agent-adapters/index.js";
import { NativePlatformTest } from "../locations/testing.js";

import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";
import { WorkspaceTransactionScopeTest } from "../settlement/testing.js";
import { WorkspaceReadTest } from "../workspace-state/testing.js";
import { NativeWriteAuthorityLive } from "./live.js";

/** The live insertion authority and a transaction scope over one filesystem. */
const liveAuthority = (root: string, workspaceDir: string) =>
  Layer.mergeAll(
    NativeWriteAuthorityLive.pipe(
      Layer.provide(Layer.merge(WorkspaceReadTest({ baseDir: root }), WorkspaceFileWriteLocksLive)),
    ),
    WorkspaceTransactionScopeTest({
      workspaceDir,
      settingsPath: `${root}/axm.json`,
      lockPath: `${root}/axm.lock`,
    }),
  ).pipe(Layer.provideMerge(NodeServices.layer));

/** A real workspace and its ordinary native leaf, which no setup has created yet. */
const fixture = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
  const workspaceDir = path.join(root, ".axm");
  yield* fs.makeDirectory(workspaceDir);
  return {
    root,
    workspaceDir,
    store: path.join(workspaceDir, "projection-containers.json"),
    file: path.join(root, "native.json"),
  };
});

const transaction = <A, E, R>(transition: Effect.Effect<A, E, R>) =>
  runWorkspaceTransaction({
    targets: [],
    claimDefaultTargets: false,
    transition,
    validate: () => Effect.void,
  });

/** One eligible insertion through the live authority, as an owner performs it under its lock. */
const insert = (args: {
  readonly file: string;
  readonly unit: string;
  readonly beforeRaw: Option.Option<string>;
  readonly afterRaw: string;
  readonly aliases?: ReadonlyArray<string>;
}) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const authority = yield* NativeWriteAuthority;
    const capture = yield* authority.captureInsertion({
      path: args.file,
      unit: args.unit,
      beforeRaw: args.beforeRaw,
      eligible: true,
      ...(args.aliases === undefined ? {} : { aliases: args.aliases }),
    });
    const createdDirectories = yield* authority.createParentDirectories(args.file);
    yield* fs.writeFileString(args.file, args.afterRaw);
    return { capture, createdDirectories };
  });

/** Insert and record one new native file. */
const insertNewFile = (file: string, unit: string) =>
  Effect.gen(function* () {
    const authority = yield* NativeWriteAuthority;
    const afterRaw = `{"${unit}":true}\n`;
    const inserted = yield* insert({ file, unit, beforeRaw: Option.none(), afterRaw });
    yield* authority.recordInsertion({ ...inserted, afterRaw });
  });

const shared = '{"u":1}';
const extended = '{"u":1,"w":2}';

/** Create the leaf through unit `u`: an inserted-key and a created-file receipt with one identity. */
const seedShared = (file: string, aliases?: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    const authority = yield* NativeWriteAuthority;
    const inserted = yield* insert({
      file,
      unit: "u",
      beforeRaw: Option.none(),
      afterRaw: shared,
      ...(aliases === undefined ? {} : { aliases }),
    });
    yield* authority.recordInsertion({ ...inserted, afterRaw: shared });
  });

describe("native insertion receipt store writes", () => {
  it.effect("refuses a store replaced with identical bytes after this closure touched it", () =>
    Effect.gen(function* () {
      const { root, workspaceDir, store } = yield* fixture;
      const fs = yield* FileSystem.FileSystem;
      yield* Effect.gen(function* () {
        const refused = yield* transaction(
          Effect.gen(function* () {
            yield* insertNewFile(`${root}/first.json`, "first.json");
            const bytes = yield* fs.readFileString(store);
            yield* fs.writeFileString(`${store}.foreign`, bytes);
            yield* fs.rename(`${store}.foreign`, store);
            return yield* insertNewFile(`${root}/second.json`, "second.json").pipe(Effect.flip);
          }),
        );
        expect(refused).toMatchObject({
          _tag: "NativeWriteRefused",
          path: store,
          cause: { _tag: "WorkspaceSnapshotError", cause: "foreign-change" },
        });
      }).pipe(Effect.provide(liveAuthority(root, workspaceDir)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});

describe("native insertion authority freshness", () => {
  it.effect("expires a receipt whose file was replaced with identical bytes", () =>
    Effect.gen(function* () {
      const { root, workspaceDir, file } = yield* fixture;
      const fs = yield* FileSystem.FileSystem;
      yield* Effect.gen(function* () {
        const authority = yield* NativeWriteAuthority;
        yield* seedShared(file);
        const capture = () =>
          authority.captureInsertion({
            path: file,
            unit: "v",
            beforeRaw: Option.some(shared),
            eligible: false,
          });
        // An earlier call proves the shared identity live before the replacement.
        expect((yield* capture()).receipts).toHaveLength(2);
        yield* fs.writeFileString(`${file}.foreign`, shared);
        yield* fs.rename(`${file}.foreign`, file);
        expect((yield* capture()).receipts).toEqual([]);
        expect(
          yield* authority.resolveInsertions({ path: file, units: ["u"], raw: shared }),
        ).toEqual(Option.none());
      }).pipe(Effect.provide(liveAuthority(root, workspaceDir)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("refuses a record after a shared prior alias is retargeted after the write", () =>
    Effect.gen(function* () {
      const { root, workspaceDir, store, file } = yield* fixture;
      const path = yield* Path.Path;
      const fs = yield* FileSystem.FileSystem;
      const alias = path.join(root, "alias.json");
      yield* fs.symlink("native.json", alias);
      yield* Effect.gen(function* () {
        const authority = yield* NativeWriteAuthority;
        yield* seedShared(file, [alias]);
        const captureShared = () =>
          authority.captureInsertion({
            path: file,
            unit: "v",
            beforeRaw: Option.some(shared),
            eligible: false,
          });
        // An earlier record recaptures the shared prior identity after its write.
        yield* authority.recordInsertion({
          capture: yield* captureShared(),
          afterRaw: shared,
          createdDirectories: [],
        });
        const capture = yield* captureShared();
        expect(capture.receipts).toHaveLength(2);
        const before = yield* fs.readFileString(store);
        // The alias still addresses the container, through another link.
        yield* fs.remove(alias);
        yield* fs.symlink(file, alias);
        const refused = yield* authority
          .recordInsertion({ capture, afterRaw: shared, createdDirectories: [] })
          .pipe(Effect.flip);
        expect(refused).toMatchObject({
          _tag: "NativeWriteRefused",
          path: file,
          cause: "native-alias-changed-during-write",
        });
        expect(yield* fs.readFileString(store)).toBe(before);
      }).pipe(Effect.provide(liveAuthority(root, workspaceDir)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("refuses a capture whose baseline disagrees with disk or whose leaf dangles", () =>
    Effect.gen(function* () {
      const { root, workspaceDir, file } = yield* fixture;
      const path = yield* Path.Path;
      const fs = yield* FileSystem.FileSystem;
      const empty = path.join(root, "empty.json");
      const dangling = path.join(root, "dangling.json");
      yield* fs.writeFileString(empty, "");
      yield* fs.symlink("missing.json", dangling);
      yield* Effect.gen(function* () {
        const authority = yield* NativeWriteAuthority;
        const capture = (target: string, beforeRaw: Option.Option<string>) =>
          authority.captureInsertion({ path: target, unit: "v", beforeRaw, eligible: true });
        const mismatched = [
          yield* capture(file, Option.some("")).pipe(Effect.flip),
          yield* capture(empty, Option.none()).pipe(Effect.flip),
        ];
        expect(mismatched.map(({ path, cause }) => ({ path, cause }))).toEqual([
          { path: file, cause: "native-content-changed-before-capture" },
          { path: empty, cause: "native-content-changed-before-capture" },
        ]);
        expect(yield* capture(dangling, Option.none()).pipe(Effect.flip)).toMatchObject({
          _tag: "NativeWriteRefused",
          path: dangling,
          cause: { _tag: "NativeLocationError", reason: "dangling-leaf" },
        });
      }).pipe(Effect.provide(liveAuthority(root, workspaceDir)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});

describe("native insertion withdrawal freshness", () => {
  it.effect("withdraws nothing when the file no longer holds the caller's bytes", () =>
    Effect.gen(function* () {
      const { root, workspaceDir, store, file } = yield* fixture;
      const fs = yield* FileSystem.FileSystem;
      yield* Effect.gen(function* () {
        const authority = yield* NativeWriteAuthority;
        yield* seedShared(file);
        const before = yield* fs.readFileString(store);
        yield* fs.writeFileString(file, extended);
        const withdraw = (raw: string) =>
          authority.withdrawInsertions({
            path: file,
            units: ["u"],
            raw,
            retire: { unit: "u", empty: true, renderedEmpty: true },
          });
        expect(yield* withdraw(shared)).toEqual({ resolution: Option.none(), retired: false });
        yield* fs.remove(file);
        // An absent file is not an empty one.
        expect(yield* withdraw("")).toEqual({ resolution: Option.none(), retired: false });
        expect(yield* fs.readFileString(store)).toBe(before);
      }).pipe(Effect.provide(liveAuthority(root, workspaceDir)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("forgets nothing when a record with forgotten units is refused", () =>
    Effect.gen(function* () {
      const { root, workspaceDir, store, file } = yield* fixture;
      const fs = yield* FileSystem.FileSystem;
      yield* Effect.gen(function* () {
        const authority = yield* NativeWriteAuthority;
        yield* seedShared(file);
        const added = yield* insert({
          file,
          unit: "w",
          beforeRaw: Option.some(shared),
          afterRaw: extended,
        });
        yield* authority.recordInsertion({ ...added, afterRaw: extended });
        const capture = yield* authority.captureInsertion({
          path: file,
          unit: "w",
          beforeRaw: Option.some(extended),
          eligible: false,
        });
        const before = yield* fs.readFileString(store);
        // The same bytes under a new entry identity.
        yield* fs.writeFileString(`${file}.foreign`, shared);
        yield* fs.rename(`${file}.foreign`, file);
        const refused = yield* authority
          .recordInsertion({
            capture,
            afterRaw: shared,
            createdDirectories: [],
            forgetUnits: ["w"],
          })
          .pipe(Effect.flip);
        expect(refused).toMatchObject({
          _tag: "NativeWriteRefused",
          path: file,
          cause: "native-route-changed-during-write",
        });
        expect(yield* fs.readFileString(store)).toBe(before);
      }).pipe(Effect.provide(liveAuthority(root, workspaceDir)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});
