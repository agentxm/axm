import { runWorkspaceTransaction } from "../../settlement/testing.js";

import { linkSync, symlinkSync, unlinkSync } from "node:fs";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { LOCKFILE_VERSION, SkillLockEntrySchema } from "./lockfile/schema.js";
import { writeLockfileAtPath } from "./lockfile/lockfile.js";
import { SettingsSchema } from "./settings/schema.js";
import { writeSettingsAtPath } from "./settings/settings.js";

import { NativePlatformTest } from "../../locations/testing.js";
import { WorkspaceFileWriteLocks } from "../../settlement/index.js";

import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { WorkspaceTransactionScopeTest } from "../../settlement/testing.js";
import { prepareDocumentRoundTrip } from "./document-round-trip.js";

const fixture = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
  const runtimeDir = path.join(root, ".axm");
  yield* fs.makeDirectory(runtimeDir);
  return { root, runtimeDir, store: path.join(runtimeDir, "projection-containers.json") };
});

/** Locks and a transaction scope over the native filesystem. */
const settlement = (root: string, runtimeDir: string) =>
  Layer.merge(
    WorkspaceFileWriteLocksLive,
    WorkspaceTransactionScopeTest({
      workspaceDir: runtimeDir,
      settingsPath: `${root}/axm.json`,
      lockPath: `${root}/axm.lock`,
    }),
  ).pipe(Layer.provideMerge(NodeServices.layer));

/**
 * Publish one created document through the round trip and its receipt-store
 * update. `republish` repeats the publication over the unchanged file, whose
 * receipt decodes identically to the stored one.
 */
const publishCreated = (
  args: { readonly root: string; readonly runtimeDir: string },
  name: string,
  options?: { readonly republish?: boolean; readonly beforeFinish?: Effect.Effect<void> },
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const locks = yield* WorkspaceFileWriteLocks;
    const target = path.join(args.root, name);
    const prepared = yield* prepareDocumentRoundTrip({
      context: { nativeRoot: args.root, runtimeDir: args.runtimeDir, eligible: true, locks },
      target,
      before: undefined,
      after: `{"${name}":true}\n`,
      unitPrefix: `["${name}",`,
      insertions: [`["${name}","owned"]`],
      withdrawals: [],
      acceptRestored: () => Effect.succeed(true),
      mapFailure: (failedTarget, cause) => ({ target: failedTarget, cause }),
    });
    if (options?.republish !== true) {
      yield* prepared.revalidate;
      yield* fs.writeFileString(target, prepared.content);
    }
    const staged = yield* fs.stat(target);
    if (options?.beforeFinish !== undefined) yield* options.beforeFinish;
    yield* prepared.finish(staged);
  });

const transaction = <A, E, R>(transition: Effect.Effect<A, E, R>) =>
  runWorkspaceTransaction({
    targets: [],
    claimDefaultTargets: false,
    transition,
    validate: () => Effect.void,
  });

describe("document round-trip receipt store writes", () => {
  it.effect("refuses a key-order no-op over a store replaced after this closure touched it", () =>
    Effect.gen(function* () {
      const paths = yield* fixture;
      const fs = yield* FileSystem.FileSystem;
      yield* Effect.gen(function* () {
        const refused = yield* transaction(
          Effect.gen(function* () {
            yield* publishCreated(paths, "first.json");
            const bytes = yield* fs.readFileString(paths.store);
            yield* fs.writeFileString(`${paths.store}.foreign`, bytes);
            yield* fs.rename(`${paths.store}.foreign`, paths.store);
            return yield* publishCreated(paths, "first.json", { republish: true }).pipe(
              Effect.flip,
            );
          }),
        );
        expect(refused).toMatchObject({
          target: `${paths.root}/first.json`,
          cause: {
            target: paths.store,
            cause: { _tag: "WorkspaceSnapshotError", cause: "foreign-change" },
          },
        });
      }).pipe(Effect.provide(settlement(paths.root, paths.runtimeDir)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("rewrites a store deleted between its locked read and a key-order no-op", () =>
    Effect.gen(function* () {
      const paths = yield* fixture;
      const fs = yield* FileSystem.FileSystem;
      yield* Effect.gen(function* () {
        yield* transaction(publishCreated(paths, "first.json"));
        const bytes = yield* fs.readFileString(paths.store);
        const real = yield* FileSystem.FileSystem;
        // Delete the store as soon as the update's locked read has returned it.
        let armed = false;
        const deleting = FileSystem.make({
          ...real,
          readFile: (file) =>
            real.readFile(file).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (!armed || file !== paths.store) return;
                  armed = false;
                  unlinkSync(file);
                }),
              ),
            ),
        });
        yield* transaction(
          publishCreated(paths, "first.json", {
            republish: true,
            beforeFinish: Effect.sync(() => {
              armed = true;
            }),
          }).pipe(Effect.provideService(FileSystem.FileSystem, deleting)),
        );
        expect(yield* fs.readFileString(paths.store)).toBe(bytes);
      }).pipe(Effect.provide(settlement(paths.root, paths.runtimeDir)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});

describe("document round-trip preparation of an existing document", () => {
  it.effect(
    "stored inverse selection uses one observed document identity and publication still rejects a replacement",
    () =>
      Effect.gen(function* () {
        const paths = yield* fixture;
        const fs = yield* FileSystem.FileSystem;
        const name = "owned.json",
          target = paths.root + "/" + name;
        yield* Effect.gen(function* () {
          yield* transaction(publishCreated(paths, name));
          const before = yield* fs.readFileString(target);
          const locks = yield* WorkspaceFileWriteLocks;
          const lookedUp: string[] = [];
          const counted = FileSystem.make({
            ...fs,
            lstat: (file) =>
              fs.lstat(file).pipe(
                Effect.tap(() =>
                  Effect.sync(() => {
                    if (file === target) lookedUp.push(file);
                  }),
                ),
              ),
          });
          const prepare = (withdrawals: readonly string[]) =>
            prepareDocumentRoundTrip({
              context: {
                nativeRoot: paths.root,
                runtimeDir: paths.runtimeDir,
                eligible: true,
                locks,
              },
              target,
              before,
              after: "{}\n",
              unitPrefix: `["${name}",`,
              insertions: [],
              withdrawals,
              acceptAbsent: true,
              acceptRestored: () => Effect.succeed(true),
              mapFailure: (failedTarget, cause) => ({ target: failedTarget, cause }),
            }).pipe(Effect.provideService(FileSystem.FileSystem, counted));
          expect((yield* prepare([])).remove).toBe(false);
          const initial = lookedUp.splice(0);
          expect(initial.length).toBeGreaterThan(0);
          const selected = yield* prepare([`["${name}","owned"]`]);
          expect(selected.remove).toBe(true);
          expect(selected.content).toBe("");
          expect(lookedUp.splice(0)).toEqual(initial);
          yield* fs.writeFileString(target + ".replacement", before);
          yield* fs.rename(target + ".replacement", target);
          expect((yield* selected.revalidate.pipe(Effect.result))._tag).toBe("Failure");
          const foreign = yield* prepare([`["${name}","owned"]`]);
          expect(foreign.remove).toBe(false);
          expect(foreign.content).toBe("{}\n");
          expect(yield* fs.readFileString(target)).toBe(before);
        }).pipe(Effect.provide(settlement(paths.root, paths.runtimeDir)));
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("refuses a hardlinked or dangling document before capturing it", () =>
    Effect.gen(function* () {
      const paths = yield* fixture;
      const fs = yield* FileSystem.FileSystem;
      const linked = `${paths.root}/linked.json`;
      const dangling = `${paths.root}/dangling.json`;
      yield* fs.writeFileString(linked, '{"a":1}\n');
      linkSync(linked, `${paths.root}/linked-copy.json`);
      symlinkSync("missing.json", dangling);
      const refusal = (target: string) =>
        transaction(
          Effect.gen(function* () {
            const locks = yield* WorkspaceFileWriteLocks;
            return yield* prepareDocumentRoundTrip({
              context: {
                nativeRoot: paths.root,
                runtimeDir: paths.runtimeDir,
                eligible: true,
                locks,
              },
              target,
              before: '{"a":1}\n',
              after: '{"a":1,"b":2}\n',
              unitPrefix: `["doc",`,
              insertions: [`["doc","b"]`],
              withdrawals: [],
              acceptRestored: () => Effect.succeed(true),
              mapFailure: (failedTarget, cause) => ({ target: failedTarget, cause }),
            });
          }),
        ).pipe(Effect.provide(settlement(paths.root, paths.runtimeDir)), Effect.flip);
      expect(yield* refusal(linked)).toMatchObject({
        target: linked,
        cause: { _tag: "NativeLocationError", reason: "hardlink" },
      });
      expect(yield* refusal(dangling)).toMatchObject({
        target: dangling,
        cause: { _tag: "NativeLocationError", reason: "dangling-leaf" },
      });
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});

it.effect.each(["replace file", "replace parent", "edit bytes"] as const)(
  "settings refuses a competing change during structural receipt selection: %s",
  (change) =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem,
        path = yield* Path.Path;
      const base = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const root = path.join(base, "project"),
        runtimeDir = path.join(root, ".axm");
      const target = path.join(root, "axm.json"),
        store = path.join(runtimeDir, "projection-containers.json");
      const original = '{"agents":[]}\n',
        edited = '{"agents":["cursor"]}\n';
      yield* fs.makeDirectory(runtimeDir, { recursive: true });
      yield* fs.writeFileString(target, original);
      const settings = yield* Schema.decodeUnknownEffect(SettingsSchema)({
        agents: ["claude-code"],
      });
      let changed = false,
        published = false;
      const forwarding = FileSystem.make({
        ...fs,
        lstat: (name) =>
          Effect.gen(function* () {
            if (name === store && !changed) {
              changed = true;
              const moved = path.join(base, "moved");
              if (change === "replace parent") {
                yield* fs.rename(root, moved);
                yield* fs.makeDirectory(runtimeDir, { recursive: true });
                yield* fs.rename(path.join(moved, "axm.json"), target);
              } else if (change === "replace file") {
                yield* fs.rename(target, moved);
                yield* fs.writeFileString(target, original);
              } else yield* fs.writeFileString(target, edited);
            }
            return yield* fs.lstat(name);
          }),
        rename: (from, to) =>
          fs.rename(from, to).pipe(
            Effect.tap(() =>
              Effect.sync(() => {
                if (to === target) published = true;
              }),
            ),
          ),
      });
      const result = yield* Effect.gen(function* () {
        const locks = yield* WorkspaceFileWriteLocks;
        return yield* writeSettingsAtPath(target, settings, {
          locks,
          nativeRoot: root,
          runtimeDir,
          eligible: true,
        }).pipe(Effect.provideService(FileSystem.FileSystem, forwarding), Effect.result);
      }).pipe(Effect.provide(settlement(root, runtimeDir)));
      expect(result).toMatchObject({
        _tag: "Failure",
        failure: { cause: "document-changed-before-publication" },
      });
      expect({ changed, published }).toEqual({ changed: true, published: false });
      expect(yield* fs.readFileString(target)).toBe(change === "edit bytes" ? edited : original);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect.each(["axm.json", "axm.lock"] as const)(
  "document receipt publication refuses an equal-byte replacement after journal readback: %s",
  (document) =>
    Effect.gen(function* () {
      const paths = yield* fixture;
      const host = yield* FileSystem.FileSystem,
        path = yield* Path.Path;
      const file = path.join(paths.root, document),
        previous = path.join(paths.root, "previous-document");
      const original = document === "axm.json" ? '{"agents":[]}\n' : "version = 1\n";
      yield* host.writeFileString(file, original);
      const settings = yield* Schema.decodeUnknownEffect(SettingsSchema)({ agents: ["cursor"] });
      let installed = false,
        replaced = false;
      let competingContent = "";
      const forwarding = FileSystem.make({
        ...host,
        rename: (from, to) =>
          host.rename(from, to).pipe(
            Effect.tap(() =>
              Effect.sync(() => {
                if (to === file) installed = true;
              }),
            ),
          ),
        readFile: (target) =>
          host.readFile(target).pipe(
            Effect.tap((bytes) =>
              Effect.gen(function* () {
                if (target === file && installed && !replaced) {
                  replaced = true;
                  competingContent = new TextDecoder().decode(bytes);
                  yield* host.rename(file, previous);
                  yield* host.writeFile(file, bytes);
                }
              }),
            ),
          ),
      });
      const result = yield* Effect.gen(function* () {
        const locks = yield* WorkspaceFileWriteLocks;
        const authority = {
          nativeRoot: paths.root,
          runtimeDir: paths.runtimeDir,
          eligible: true,
          locks,
        };
        const tree = "sha256-tree-v2:" + "0".repeat(64);
        const entry = yield* Schema.decodeUnknownEffect(SkillLockEntrySchema)({
          source: { type: "path", path: "/sources/review" },
          identity: { owner: "@acme", name: "review" },
          resolved: { tree },
          treeIntegrity: tree,
        });
        return yield* transaction(
          Effect.gen(function* () {
            if (document === "axm.json")
              return yield* writeSettingsAtPath(file, settings, authority);
            return yield* writeLockfileAtPath(
              file,
              { lockfileVersion: LOCKFILE_VERSION, skills: { review: entry } },
              authority,
            );
          }),
        ).pipe(Effect.result);
      }).pipe(
        Effect.provide(
          Layer.merge(
            WorkspaceFileWriteLocksLive,
            WorkspaceTransactionScopeTest({
              workspaceDir: paths.runtimeDir,
              settingsPath: path.join(paths.root, "axm.json"),
              lockPath: path.join(paths.root, "axm.lock"),
            }),
          ),
        ),
        Effect.provideService(FileSystem.FileSystem, forwarding),
      );
      if (
        result._tag === "Failure" &&
        result.failure._tag === "WorkspaceRestorationIncomplete" &&
        result.failure.snapshotDir
      ) {
        const directory = result.failure.snapshotDir;
        yield* Effect.addFinalizer(() =>
          host.remove(directory, { recursive: true, force: true }).pipe(Effect.orDie),
        );
      }
      expect({ installed, replaced }).toEqual({ installed: true, replaced: true });
      expect(yield* host.readFileString(file)).toBe(competingContent);
      expect(yield* host.readFileString(previous)).toBe(competingContent);
      expect(yield* host.exists(paths.store)).toBe(false);
      expect(result._tag).toBe("Failure");
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect.each(["before the settings edit", "after the settings rename"] as const)(
  "a competing unreadable receipt store is preserved when observed %s",
  (when) =>
    Effect.gen(function* () {
      const paths = yield* fixture;
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const file = path.join(paths.root, "axm.json");
      const original = '{"agents":[]}\n';
      const badStore = "{independent invalid receipt data";
      yield* fs.writeFileString(file, original);
      yield* fs.writeFileString(
        paths.store,
        when === "before the settings edit"
          ? badStore
          : JSON.stringify({ version: 1, entries: [], createdDirectories: [] }),
      );
      const proposed = yield* Schema.decodeUnknownEffect(SettingsSchema)({ agents: ["cursor"] });
      let published = false;
      const forwarding = FileSystem.make({
        ...fs,
        rename: (from, to) =>
          fs.rename(from, to).pipe(
            Effect.tap(() =>
              Effect.gen(function* () {
                if (to !== file || published) return;
                published = true;
                if (when === "after the settings rename")
                  yield* fs.writeFileString(paths.store, badStore);
              }),
            ),
          ),
      });
      const result = yield* Effect.gen(function* () {
        const locks = yield* WorkspaceFileWriteLocks;
        return yield* transaction(
          writeSettingsAtPath(file, proposed, {
            locks,
            nativeRoot: paths.root,
            runtimeDir: paths.runtimeDir,
            eligible: true,
          }),
        ).pipe(Effect.result);
      }).pipe(
        Effect.provide(
          Layer.merge(
            WorkspaceFileWriteLocksLive,
            WorkspaceTransactionScopeTest({
              workspaceDir: paths.runtimeDir,
              settingsPath: file,
              lockPath: path.join(paths.root, "axm.lock"),
            }),
          ),
        ),
        Effect.provideService(FileSystem.FileSystem, forwarding),
      );
      expect(result._tag).toBe("Failure");
      expect(published).toBe(when === "after the settings rename");
      expect(yield* fs.readFileString(paths.store)).toBe(badStore);
      expect(yield* fs.readFileString(file)).toBe(original);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
