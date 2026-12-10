import { runWorkspaceTransaction } from "../settlement/testing.js";
import { readFileStringIfPresent } from "@agentxm/host-primitives";

import { NativePlatformTest } from "../locations/testing.js";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import {
  NativeWriteAuthority,
  prepareNativeFileWrite,
  prepareNativeParentDirectories,
} from "../agent-adapters/index.js";
import { readContainerReceipts } from "../locations/index.js";
import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";

import { WorkspaceTransactionScopeTest } from "../settlement/testing.js";
import { WorkspaceReadTest } from "../workspace-state/testing.js";
import { NativeWriteAuthorityLive } from "./live.js";

export const specification = defineSpecification({
  requirement: "workspace/locations/native-insertions-retire-only-proven-containers",
  title: "Native insertion receipts preserve exact baselines and expire on foreign changes",
  statement:
    "AXM shall distinguish an absent native container from a preexisting empty one, restore eligible insertion baselines only under continuous identity and digest proof, and retire only proven created containers and empty unchanged ancestors.",
  class: "functional",
  role: "supporting",
  goals: ["workspace-intent-fidelity", "safe-repetition"],
  boundary: "platform",
  boundaryRationale:
    "Real native files and replacement identities exercise the live authority and persisted receipts.",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const authorityLayer = (root: string) =>
  NativeWriteAuthorityLive.pipe(
    Layer.provide(Layer.merge(WorkspaceReadTest({ baseDir: root }), WorkspaceFileWriteLocksLive)),
  );

describe("native insertion receipts", () => {
  it.effect(
    "an admitted child needs no second ancestor walk when its parent exists and a later nested workspace is refused",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const ancestor = path.join(root, "packages");
        const parent = path.join(ancestor, "rules");
        const marker = path.join(ancestor, "axm.json");
        const leaf = path.join(parent, "example");
        yield* fs.makeDirectory(parent, { recursive: true });
        const probes: string[] = [];
        const counted = FileSystem.make({
          ...fs,
          access: (target, options) =>
            Effect.sync(() => probes.push(target)).pipe(Effect.andThen(fs.access(target, options))),
        });
        yield* Effect.gen(function* () {
          const authority = yield* NativeWriteAuthority;
          const prepare = prepareNativeParentDirectories(authority, {
            path: leaf,
            unit: "example",
            eligible: true,
          });
          const record = yield* prepare;
          yield* record;
          expect(probes.filter((target) => target === marker)).toHaveLength(1);
          expect(yield* fs.exists(leaf)).toBe(false);
          yield* fs.writeFileString(marker, "{}");
          expect(yield* prepare.pipe(Effect.result)).toMatchObject({
            _tag: "Failure",
            failure: { _tag: "NativeWriteRefused", cause: { reason: "workspace-conflict" } },
          });
          expect(yield* fs.readFileString(marker)).toBe("{}");
          expect(yield* fs.exists(leaf)).toBe(false);
        }).pipe(
          Effect.provide(authorityLayer(root)),
          Effect.provideService(FileSystem.FileSystem, counted),
        );
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
  it.effect.each([false, true])(
    "capturing an insertion inspects the container after reading its bytes if a nested workspace appears: %s",
    (changed) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const parent = path.join(root, "native");
        const file = path.join(parent, "settings.json");
        const marker = path.join(parent, "axm.json");
        yield* fs.makeDirectory(parent);
        yield* fs.writeFileString(file, "original");
        let read = false;
        const observed: FileSystem.FileSystem = {
          ...fs,
          readFileString: (entry, encoding) =>
            fs.readFileString(entry, encoding).pipe(
              Effect.tap(() =>
                Effect.gen(function* () {
                  if (entry !== file) return;
                  read = true;
                  if (changed) yield* fs.writeFileString(marker, "new owner");
                }),
              ),
            ),
        };
        const result = yield* Effect.gen(function* () {
          const authority = yield* NativeWriteAuthority;
          return yield* authority
            .captureInsertion({
              path: file,
              beforeRaw: Option.some("original"),
              eligible: true,
              unit: "selected",
            })
            .pipe(Effect.result);
        }).pipe(
          Effect.provide(authorityLayer(root)),
          Effect.provideService(FileSystem.FileSystem, observed),
        );
        expect(read).toBe(true);
        if (changed) {
          expect(result).toMatchObject({
            _tag: "Failure",
            failure: { _tag: "NativeWriteRefused", cause: { reason: "workspace-conflict" } },
          });
          expect(yield* fs.readFileString(marker)).toBe("new owner");
        } else
          expect(result).toMatchObject({
            _tag: "Success",
            success: { physicalPath: file, beforeIdentity: { _tag: "Some" } },
          });
        expect(yield* fs.readFileString(file)).toBe("original");
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
  it.effect(
    "the file journal preserves the selected path if a parent redirects during ancestor protection",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem,
          path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const runtime = path.join(root, ".axm"),
          parent = path.join(root, "selected");
        const neighbor = path.join(root, "neighbor"),
          file = path.join(parent, "file");
        for (const dir of [runtime, parent, neighbor]) yield* fs.makeDirectory(dir);
        yield* fs.writeFileString(file, "selected");
        yield* fs.writeFileString(path.join(neighbor, "file"), "independent");
        let armed = false,
          redirected = false;
        const counted = {
          ...fs,
          exists: (entry: string) =>
            Effect.gen(function* () {
              if (armed && !redirected && entry === parent) {
                redirected = true;
                yield* fs.rename(parent, parent + "-original");
                yield* fs.symlink(neighbor, parent);
              }
              return yield* fs.exists(entry);
            }),
        };
        const transition = Effect.gen(function* () {
          const writer = yield* NativeWriteAuthority;
          armed = true;
          yield* writer.protect(file);
          yield* fs.writeFileString(file, "changed");
        });
        const result = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition,
          validate: () => Effect.void,
        }).pipe(
          Effect.provide(
            Layer.merge(
              authorityLayer(root),
              WorkspaceTransactionScopeTest({
                workspaceDir: runtime,
                settingsPath: path.join(root, "axm.json"),
                lockPath: path.join(root, "axm.lock"),
              }),
            ),
          ),
          Effect.provideService(FileSystem.FileSystem, counted),
          Effect.result,
        );
        expect(redirected).toBe(true);
        expect(result._tag).toBe("Failure");
        expect(yield* fs.readFileString(path.join(neighbor, "file"))).toBe("independent");
        expect(yield* fs.readFileString(path.join(parent + "-original", "file"))).toBe("selected");
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect.each(["unchanged", "redirected while held", "redirected after release"] as const)(
    "nominates the file only for the lifetime of its write lock: %s",
    (change) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem,
          path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const parent = path.join(root, "native"),
          sibling = path.join(root, "sibling"),
          old = parent + "-saved";
        const target = path.join(parent, "file"),
          other = path.join(sibling, "file");
        yield* fs.makeDirectory(parent);
        yield* fs.makeDirectory(sibling);
        yield* fs.writeFileString(target, "original");
        yield* fs.writeFileString(other, "neighbor");
        const scope = WorkspaceTransactionScopeTest({
          workspaceDir: path.join(root, ".axm"),
          settingsPath: path.join(root, "axm.json"),
          lockPath: path.join(root, "axm.lock"),
        });
        const result = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: Effect.gen(function* () {
            const authority = yield* NativeWriteAuthority;
            const redirectParent = fs
              .rename(parent, old)
              .pipe(Effect.andThen(fs.symlink(sibling, parent)));
            const protect = authority.protect(target, { parents: "journaled" });
            if (change === "redirected after release") {
              const captured = yield* authority.withExclusiveWrite(target, Effect.context<never>());
              yield* redirectParent;
              return yield* protect.pipe(Effect.provide(captured), Effect.result);
            }
            return yield* authority.withExclusiveWrite(
              target,
              Effect.gen(function* () {
                if (change === "redirected while held") yield* redirectParent;
                return yield* protect.pipe(
                  Effect.andThen(fs.writeFileString(target, "published")),
                  Effect.result,
                );
              }),
            );
          }),
          validate: () => Effect.void,
        }).pipe(Effect.provide(authorityLayer(root).pipe(Layer.provideMerge(scope))));
        expect(result._tag).toBe(change === "redirected while held" ? "Failure" : "Success");
        expect(yield* fs.readFileString(other)).toBe("neighbor");
        expect(
          yield* fs.readFileString(change === "unchanged" ? target : path.join(old, "file")),
        ).toBe(change === "unchanged" ? "published" : "original");
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect.each([false, true])(
    "a protected file selects its missing parent once and preserves foreign children on rollback: %s",
    (changed) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const runtime = path.join(root, ".axm");
        yield* fs.makeDirectory(runtime);
        const first = path.join(root, "native");
        const parent = path.join(first, "nested");
        const file = path.join(parent, "output.json");
        const foreign = path.join(parent, "outside.txt");
        let scans = 0;
        let started = false;
        const observed: FileSystem.FileSystem = {
          ...fs,
          exists: (target) =>
            Effect.suspend(() => {
              if (!started && target === parent) scans++;
              return fs.exists(target);
            }),
          makeDirectory: (target, options) =>
            Effect.suspend(() => {
              if (target === first) started = true;
              return fs.makeDirectory(target, options);
            }),
        };
        const settlement = WorkspaceTransactionScopeTest({
          workspaceDir: runtime,
          settingsPath: path.join(root, "axm.json"),
          lockPath: path.join(root, "axm.lock"),
        });
        const outcome = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: Effect.gen(function* () {
            const authority = yield* NativeWriteAuthority;
            const created = yield* prepareNativeFileWrite(authority, file, Option.none());
            expect(created.map((entry) => entry.physicalPath)).toEqual([first, parent]);
            yield* fs.writeFileString(file, "owned");
            yield* authority.record({ path: file, change: "created" });
            if (changed) yield* fs.writeFileString(foreign, "foreign");
            return yield* Effect.fail("publication failed");
          }),
          validate: () => Effect.void,
        }).pipe(
          Effect.provide(Layer.merge(authorityLayer(root), settlement)),
          Effect.provideService(FileSystem.FileSystem, observed),
          Effect.result,
        );
        expect(scans).toBe(1);
        expect(outcome._tag).toBe("Failure");
        if (changed) {
          expect(yield* fs.readFileString(foreign)).toBe("foreign");
          if (
            outcome._tag === "Failure" &&
            typeof outcome.failure !== "string" &&
            outcome.failure._tag === "WorkspaceRestorationIncomplete" &&
            outcome.failure.snapshotDir !== undefined
          )
            yield* fs.remove(outcome.failure.snapshotDir, { recursive: true, force: true });
        } else {
          expect(outcome).toMatchObject({ _tag: "Failure", failure: "publication failed" });
          expect(yield* fs.exists(first)).toBe(false);
        }
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect.each([
    "present",
    "displaced",
    "redirected",
    "appeared",
    "new workspace marker",
  ] as const)(
    "a file publication checks its selected target after journaling under the writer lock: %s",
    (state) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const runtime = path.join(root, ".axm");
        const parent = path.join(root, "native");
        const previous = path.join(root, "previous");
        const other = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const target = path.join(parent, "settings.json");
        const external = path.join(other, "settings.json");
        yield* fs.makeDirectory(runtime);
        yield* fs.makeDirectory(parent);
        if (state !== "appeared") yield* fs.writeFileString(target, "original");
        yield* fs.writeFileString(external, "foreign");
        const selected = WorkspaceTransactionScopeTest({
          workspaceDir: runtime,
          settingsPath: path.join(root, "axm.json"),
          lockPath: path.join(root, "axm.lock"),
        });
        const attempted = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: Effect.gen(function* () {
            const authority = yield* NativeWriteAuthority;
            return yield* authority.withExclusiveWrite(
              target,
              Effect.gen(function* () {
                const before = yield* readFileStringIfPresent(fs, target);
                const preparing = {
                  ...authority,
                  protect: (...args: Parameters<typeof authority.protect>) =>
                    authority.protect(...args).pipe(
                      Effect.tap(() =>
                        Effect.gen(function* () {
                          if (state === "present") return;
                          if (state === "new workspace marker")
                            return yield* fs
                              .writeFileString(path.join(parent, "axm.json"), "foreign workspace")
                              .pipe(Effect.orDie);
                          if (state === "appeared")
                            return yield* fs.writeFileString(target, "new file").pipe(Effect.orDie);
                          yield* fs.rename(parent, previous).pipe(Effect.orDie);
                          if (state === "redirected")
                            yield* fs.symlink(other, parent).pipe(Effect.orDie);
                        }),
                      ),
                    ),
                };
                return yield* prepareNativeFileWrite(preparing, target, before).pipe(
                  Effect.andThen(fs.writeFileString(target, "updated")),
                  Effect.result,
                );
              }),
            );
          }),
          validate: () => Effect.void,
        }).pipe(Effect.provide(Layer.merge(authorityLayer(root), selected)));
        expect(yield* fs.readFileString(external)).toBe("foreign");
        if (state === "present") {
          expect(attempted._tag).toBe("Success");
          expect(yield* fs.readFileString(target)).toBe("updated");
        } else {
          expect(attempted).toMatchObject({
            _tag: "Failure",
            failure: { _tag: "NativeWriteRefused" },
          });
          if (state === "new workspace marker") {
            expect(yield* fs.readFileString(path.join(parent, "axm.json"))).toBe(
              "foreign workspace",
            );
            expect(yield* fs.readFileString(target)).toBe("original");
            return;
          }
          if (state === "appeared") {
            expect(yield* fs.readFileString(target)).toBe("new file");
            return;
          }
          expect(yield* fs.readFileString(path.join(previous, "settings.json"))).toBe("original");
          if (state === "displaced") expect(yield* fs.exists(parent)).toBe(false);
          else expect(yield* fs.readLink(parent)).toBe(other);
        }
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect.each([false, true])(
    "a present insertion uses its existing file identity and detects the same file in a replacement parent: %s",
    (replaced) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const parent = path.join(root, "native");
        const target = path.join(parent, "instructions.json");
        yield* fs.makeDirectory(parent);
        yield* fs.writeFileString(target, "{}");
        let parentScans = 0;
        const port: FileSystem.FileSystem = {
          ...fs,
          exists: (name) =>
            Effect.suspend(() => {
              if (name === parent) parentScans++;
              return fs.exists(name);
            }),
        };
        yield* Effect.gen(function* () {
          const authority = yield* NativeWriteAuthority;
          const selected = {
            path: target,
            unit: "entry",
            beforeRaw: Option.some("{}"),
            eligible: true,
          };
          const capture = yield* authority.captureInsertion(selected);
          expect(Option.isSome(capture.beforeIdentity)).toBe(true);
          const afterRaw = '{"entry":1}';
          yield* fs.writeFileString(target, afterRaw);
          if (replaced) {
            const previous = parent + "-old";
            yield* fs.rename(parent, previous);
            yield* fs.makeDirectory(parent);
            yield* fs.link(path.join(previous, path.basename(target)), target);
          }
          const record = yield* authority
            .recordInsertion({ capture, afterRaw, createdDirectories: [] })
            .pipe(Effect.result);
          expect(parentScans).toBe(0);
          const stored = yield* readContainerReceipts(path.join(root, ".axm"));
          if (replaced) {
            expect(record).toMatchObject({
              _tag: "Failure",
              failure: { _tag: "NativeWriteRefused" },
            });
            expect(stored.entries).toEqual([]);
            expect(yield* fs.readFileString(target)).toBe(afterRaw);
          } else {
            expect(record._tag).toBe("Success");
            expect(stored.entries.map((entry) => entry.unit)).toContain("entry");
          }
        }).pipe(
          Effect.provide(authorityLayer(root)),
          Effect.provideService(FileSystem.FileSystem, port),
        );
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
  it.effect.each([
    "unchanged",
    "replaced-parent",
    "redirected-parent",
    "new-workspace-marker",
  ] as const)(
    "bulk recording verifies every created directory but reads the shared native ancestor once: %s",
    (scenario) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const first = path.join(root, "one");
        const second = path.join(first, "two");
        const third = path.join(second, "three");
        const artifact = path.join(third, "four", "subject");
        let recording = false;
        let commonParentStats = 0,
          intermediateSelections = 0,
          markerChecks = 0,
          markerInserted = false;
        const marker = path.join(first, "axm.json");
        const absentParent = path.dirname(artifact);
        let parentSelections = 0;
        let mkdirStarted = false;
        const checked = FileSystem.make({
          ...fs,
          access: (file, options) =>
            Effect.suspend(() => {
              if (recording && file === marker) markerChecks++;
              if (!mkdirStarted && file === absentParent) parentSelections++;
              const access = fs.access(file, options);
              // Publish after the first complete marker selection. The decision validating
              // the newly created directories must see it even if intermediate lookups change.
              return scenario === "new-workspace-marker" &&
                recording &&
                !markerInserted &&
                file === path.join(first, ".axm")
                ? access.pipe(
                    Effect.tapError(() =>
                      Effect.gen(function* () {
                        markerInserted = true;
                        yield* fs.writeFileString(marker, "foreign workspace");
                      }),
                    ),
                  )
                : access;
            }),
          lstat: (file) =>
            Effect.suspend(() => {
              if (recording && file === second) intermediateSelections++;
              return fs.lstat(file);
            }),
          makeDirectory: (file, options) =>
            Effect.suspend(() => {
              mkdirStarted = true;
              return fs.makeDirectory(file, options);
            }),
          stat: (file) =>
            Effect.suspend(() => {
              if (recording && file === first) commonParentStats++;
              return fs.stat(file);
            }),
        });
        yield* Effect.gen(function* () {
          const authority = yield* NativeWriteAuthority;
          const record = yield* prepareNativeParentDirectories(authority, {
            path: artifact,
            unit: "nested",
            eligible: true,
          });
          expect(parentSelections).toBe(1);
          yield* fs.writeFileString(artifact, "kept");
          if (scenario === "replaced-parent" || scenario === "redirected-parent") {
            const saved = second + "-original";
            yield* fs.rename(second, saved);
            if (scenario === "redirected-parent") yield* fs.symlink(saved, second);
            else {
              yield* fs.makeDirectory(second);
              yield* fs.rename(path.join(saved, "three"), third);
            }
          }
          recording = true;
          const result = yield* record.pipe(Effect.result);
          recording = false;
          const stored = yield* readContainerReceipts(path.join(root, ".axm"));
          if (scenario === "unchanged") {
            expect(result._tag).toBe("Success");
            expect(
              stored.entries
                .filter((item) => item.unit === "nested")
                .map((item) => item.identity.physicalPath),
            ).toEqual([first, second, third, path.dirname(artifact)]);
            expect(commonParentStats).toBe(1);
            expect(intermediateSelections).toBe(0);
            // One selection of the installed artifact, one final authority check of the created directories.
            expect(markerChecks).toBe(2);
          } else {
            expect(result).toMatchObject({
              _tag: "Failure",
              failure: { _tag: "NativeWriteRefused" },
            });
            expect(stored.entries.map((item) => item.unit)).not.toContain("nested");
            expect(yield* fs.readFileString(artifact)).toBe("kept");
            if (scenario === "new-workspace-marker") {
              expect(markerInserted).toBe(true);
              expect(yield* fs.readFileString(marker)).toBe("foreign workspace");
            }
          }
        }).pipe(
          Effect.provide(authorityLayer(root)),
          Effect.provideService(FileSystem.FileSystem, checked),
        );
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
  it.effect(
    "a prepared parent receipt refuses a replacement and never owns a preexisting directory",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem,
          path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped(),
          parent = path.join(root, "existing");
        yield* fs.makeDirectory(parent);
        yield* Effect.gen(function* () {
          const authority = yield* NativeWriteAuthority;
          const existing = {
            path: path.join(parent, "ordinary"),
            unit: (physical: string) => physical,
            eligible: true,
          };
          const recordExisting = yield* prepareNativeParentDirectories(authority, existing);
          yield* fs.writeFileString(existing.path, "new leaf");
          yield* recordExisting;
          const child = path.join(parent, "new-directory"),
            artifact = path.join(child, "entry");
          const record = yield* prepareNativeParentDirectories(authority, {
            path: artifact,
            unit: "entry",
            eligible: true,
          });
          yield* fs.rename(child, child + "-foreign");
          yield* fs.makeDirectory(child);
          yield* fs.writeFileString(artifact, "replacement");
          expect(yield* Effect.flip(record)).toMatchObject({ _tag: "NativeWriteRefused" });
          expect((yield* readContainerReceipts(path.join(root, ".axm"))).entries).toEqual([]);
          expect(yield* fs.readFileString(artifact)).toBe("replacement");
        }).pipe(Effect.provide(authorityLayer(root)));
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
  it.effect.each([false, true])(
    "preserves a different empty directory published after its receipt was checked (transaction %s)",
    (inTransaction) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const parent = path.join(root, "created"),
          saved = path.join(root, "old-parent"),
          leaf = path.join(parent, "artifact");
        const runtime = path.join(root, ".axm");
        const request = { path: leaf, unit: "source", eligible: true };
        let waiting = false;
        let exchanged = false;
        const host: FileSystem.FileSystem = {
          ...fs,
          readDirectory: (entry, options) =>
            fs.readDirectory(entry, options).pipe(
              Effect.tap(() =>
                Effect.gen(function* () {
                  if (!waiting || exchanged || entry !== parent) return;
                  exchanged = true;
                  yield* fs.rename(parent, saved);
                  yield* fs.makeDirectory(parent);
                }),
              ),
            ),
        };
        const settlement = WorkspaceTransactionScopeTest({
          workspaceDir: runtime,
          settingsPath: path.join(root, "axm.json"),
          lockPath: path.join(root, "axm.lock"),
        });
        yield* Effect.gen(function* () {
          const authority = yield* NativeWriteAuthority;
          const record = yield* prepareNativeParentDirectories(authority, request);
          yield* fs.writeFileString(leaf, "managed");
          yield* record;
          yield* fs.remove(leaf);
          waiting = true;
          const cleanup = authority.retireCreatedDirectories(request);
          const result = inTransaction
            ? yield* runWorkspaceTransaction({
                claimDefaultTargets: false,
                transition: cleanup,
                validate: () => Effect.void,
              }).pipe(Effect.result)
            : yield* Effect.result(cleanup);
          expect(exchanged).toBe(true);
          expect(yield* fs.exists(parent)).toBe(true);
          expect(yield* fs.exists(saved)).toBe(true);
          expect(result._tag).toBe("Failure");
        }).pipe(
          Effect.provide(Layer.merge(authorityLayer(root), settlement)),
          Effect.provideService(FileSystem.FileSystem, host),
        );
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
  it.effect("retires a shared created parent when its last owned artifact withdraws", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const outer = path.join(root, "owned"),
        parent = path.join(outer, "shared");
      const listings: string[] = [];
      const host: FileSystem.FileSystem = {
        ...fs,
        readDirectory: (entry, options) =>
          fs
            .readDirectory(entry, options)
            .pipe(Effect.tap(() => Effect.sync(() => listings.push(entry)))),
      };
      yield* Effect.gen(function* () {
        const authority = yield* NativeWriteAuthority;
        const first = { path: path.join(parent, "first"), unit: "first" };
        const second = { path: path.join(parent, "second"), unit: "second" };
        for (const target of [first, second]) {
          const record = yield* prepareNativeParentDirectories(authority, {
            ...target,
            eligible: true,
          });
          yield* fs.writeFileString(target.path, target.unit);
          yield* record;
        }
        yield* fs.remove(first.path);
        listings.length = 0;
        yield* authority.retireCreatedDirectories(first);
        expect(listings).toContain(parent);
        expect(listings.slice(listings.lastIndexOf(parent) + 1)).not.toContain(outer);
        expect(yield* fs.readDirectory(parent)).toEqual(["second"]);
        yield* fs.remove(second.path);
        yield* authority.retireCreatedDirectories(second);
        expect(yield* fs.exists(outer)).toBe(false);
        expect((yield* readContainerReceipts(path.join(root, ".axm"))).entries).toEqual([]);
      }).pipe(
        Effect.provide(authorityLayer(root)),
        Effect.provideService(FileSystem.FileSystem, host),
      );
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
  it.effect("does not claim a parent created by another writer after insertion capture", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const parent = path.join(root, "foreign-parent");
      const file = path.join(parent, "native.json");
      yield* Effect.gen(function* () {
        const authority = yield* NativeWriteAuthority;
        const target = { path: file, unit: "new-route" };
        const capture = yield* authority.captureInsertion({
          ...target,
          beforeRaw: Option.none(),
          eligible: true,
        });
        yield* fs.makeDirectory(parent);
        const createdDirectories = yield* authority.createParentDirectories(file);
        expect(createdDirectories).toEqual([]);
        const raw = '{"owned":1}';
        yield* fs.writeFileString(file, raw);
        yield* authority.recordInsertion({ capture, afterRaw: raw, createdDirectories });
        expect(yield* authority.retireInsertion({ ...target, raw, empty: true })).toBe(true);
        expect(yield* fs.exists(parent)).toBe(true);
        expect(yield* fs.readDirectory(parent)).toEqual([]);
      }).pipe(Effect.provide(authorityLayer(root)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect(
    "resolves a complete batch through the matching inverse chain without rereading virtual bytes",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const file = path.join(root, "native.json");
        yield* Effect.gen(function* () {
          const authority = yield* NativeWriteAuthority;
          const first = '{"first":1}';
          const both = '{"first":1,"second":2}';
          const initial = yield* authority.captureInsertion({
            path: file,
            unit: "first",
            beforeRaw: Option.none(),
            eligible: true,
          });
          yield* fs.writeFileString(file, first);
          yield* authority.recordInsertion({
            createdDirectories: [],
            capture: initial,
            afterRaw: first,
          });
          const second = yield* authority.captureInsertion({
            path: file,
            unit: "second",
            beforeRaw: Option.some(first),
            eligible: true,
          });
          yield* fs.writeFileString(file, both);
          yield* authority.recordInsertion({
            createdDirectories: [],
            capture: second,
            afterRaw: both,
          });
          expect(
            Option.getOrUndefined(
              yield* authority.resolveInsertions({
                path: file,
                units: ["first", "second"],
                raw: both,
              }),
            ),
          ).toEqual({ kind: "remove-file" });
          expect(
            Option.isNone(
              yield* authority.resolveInsertions({
                path: file,
                units: ["first", "missing"],
                raw: both,
              }),
            ),
          ).toBe(true);
          expect(yield* fs.readFileString(file)).toBe(both);
          expect(
            yield* authority.retireInsertion({ path: file, unit: "first", raw: both, empty: true }),
          ).toBe(true);
          expect(yield* fs.exists(file)).toBe(false);
        }).pipe(Effect.provide(authorityLayer(root)));
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("keeps preexisting insertion receipts valid after an in-place update rolls back", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const file = path.join(root, "native.json");
      yield* fs.writeFileString(file, "{ }");
      yield* Effect.gen(function* () {
        const authority = yield* NativeWriteAuthority;
        const target = { path: file, unit: "server:first" };
        const before = '{"owned":1}';
        const initial = yield* authority.captureInsertion({
          ...target,
          beforeRaw: Option.some("{ }"),
          eligible: true,
        });
        yield* fs.writeFileString(file, before);
        yield* authority.recordInsertion({
          createdDirectories: [],
          capture: initial,
          afterRaw: before,
        });
        const receiptPath = path.join(root, ".axm", "projection-containers.json");
        const receiptBefore = yield* fs.readFileString(receiptPath);
        const identityBefore = yield* fs.stat(file);
        const result = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          transition: Effect.gen(function* () {
            const capture = yield* authority.captureInsertion({
              ...target,
              beforeRaw: Option.some(before),
              eligible: false,
            });
            yield* authority.protect(file);
            yield* fs.writeFileString(file, '{"owned":2}');
            yield* authority.record({ path: file, change: "modified" });
            yield* authority.recordInsertion({
              createdDirectories: [],
              capture,
              afterRaw: '{"owned":2}',
            });
            return yield* Effect.fail("later-step-failed");
          }),
          validate: () => Effect.void,
        }).pipe(
          Effect.provide(
            WorkspaceTransactionScopeTest({
              workspaceDir: path.join(root, ".axm"),
              settingsPath: path.join(root, "axm.json"),
              lockPath: path.join(root, "axm.lock"),
            }),
          ),
          Effect.result,
        );
        expect(result._tag).toBe("Failure");
        if (result._tag === "Failure") expect(result.failure).toBe("later-step-failed");
        expect(yield* fs.readFileString(file)).toBe(before);
        expect((yield* fs.stat(file)).ino).toEqual(identityBefore.ino);
        expect(yield* fs.readFileString(receiptPath)).toBe(receiptBefore);
        expect(
          Option.getOrUndefined(yield* authority.resolveInsertion({ ...target, raw: before })),
        ).toEqual({ kind: "restore-text", text: "{ }" });
      }).pipe(Effect.provide(authorityLayer(root)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("distinguishes absent from preexisting empty and compact native files", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      for (const before of [undefined, "", "{ }\r\n", '{"foreign":"keep"}']) {
        const root = yield* fs.makeTempDirectoryScoped();
        const file = path.join(root, "native.json");
        if (before !== undefined) yield* fs.writeFileString(file, before);
        yield* Effect.gen(function* () {
          const authority = yield* NativeWriteAuthority;
          const target = { path: file, unit: "server:first" };
          const after = before?.includes("foreign")
            ? '{"foreign":"keep","owned":1}'
            : '{"owned":1}';
          const capture = yield* authority.captureInsertion({
            ...target,
            beforeRaw: Option.fromUndefinedOr(before),
            eligible: true,
          });
          yield* authority.protect(file);
          yield* fs.writeFileString(file, after);
          yield* authority.record({
            path: file,
            change: before === undefined ? "created" : "modified",
          });
          yield* authority.recordInsertion({ createdDirectories: [], capture, afterRaw: after });
          const receiptBytes = yield* fs.readFileString(
            path.join(root, ".axm", "projection-containers.json"),
          );
          expect(receiptBytes).not.toContain("foreign");
          expect(receiptBytes).not.toContain("keep");
          expect(receiptBytes).not.toContain('"owned"');
          const resolved = yield* authority.resolveInsertion({ ...target, raw: after });
          expect(Option.getOrUndefined(resolved)).toEqual(
            before === undefined ? { kind: "remove-file" } : { kind: "restore-text", text: before },
          );
          if (before === undefined)
            expect(yield* authority.retireInsertion({ ...target, raw: after, empty: false })).toBe(
              true,
            );
          else {
            yield* fs.writeFileString(file, before);
            yield* authority.forgetInsertion(target);
            expect(yield* fs.readFileString(file)).toBe(before);
          }
          expect(yield* fs.exists(path.join(root, ".axm", "projection-containers.json"))).toBe(
            false,
          );
        }).pipe(Effect.provide(authorityLayer(root)));
      }
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("removes only proven empty created parents and retains a foreign sibling", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      for (const foreign of [false, true]) {
        const root = yield* fs.makeTempDirectoryScoped();
        const parent = path.join(root, "native", "nested");
        const file = path.join(parent, "config.json");
        yield* Effect.gen(function* () {
          const authority = yield* NativeWriteAuthority;
          const target = { path: file, unit: "server:first" };
          const raw = '{"owned":1}';
          const capture = yield* authority.captureInsertion({
            ...target,
            beforeRaw: Option.none(),
            eligible: true,
          });
          const createdDirectories = yield* authority.createParentDirectories(file);
          yield* fs.writeFileString(file, raw);
          yield* authority.recordInsertion({ createdDirectories, capture, afterRaw: raw });
          if (foreign) yield* fs.writeFileString(path.join(parent, "personal.txt"), "keep");
          expect(yield* authority.retireInsertion({ ...target, raw, empty: false })).toBe(true);
          expect(yield* fs.exists(file)).toBe(false);
          expect(yield* fs.exists(parent)).toBe(foreign);
          if (foreign)
            expect(yield* fs.readFileString(path.join(parent, "personal.txt"))).toBe("keep");
        }).pipe(Effect.provide(authorityLayer(root)));
      }
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("refuses receipt creation after an identical-byte replacement during a write", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const file = path.join(root, "native.json");
      yield* fs.writeFileString(file, "{}");
      yield* Effect.gen(function* () {
        const authority = yield* NativeWriteAuthority;
        const capture = yield* authority.captureInsertion({
          path: file,
          unit: "server:first",
          beforeRaw: Option.some("{}"),
          eligible: true,
        });
        yield* fs.rename(file, path.join(root, "original"));
        yield* fs.writeFileString(file, '{"owned":1}');
        const result = yield* authority
          .recordInsertion({ createdDirectories: [], capture, afterRaw: '{"owned":1}' })
          .pipe(Effect.result);
        expect(result._tag).toBe("Failure");
        expect((yield* readContainerReceipts(path.join(root, ".axm"))).entries).toEqual([]);
      }).pipe(Effect.provide(authorityLayer(root)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect(
    "does not refresh stale receipts after foreign content or authorize a new alias route",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const file = path.join(root, "native.json");
        const alias = path.join(root, "alias.json");
        yield* fs.writeFileString(file, "{}");
        yield* Effect.gen(function* () {
          const authority = yield* NativeWriteAuthority;
          const target = { path: file, unit: "server:first" };
          const first = '{"owned":1}';
          const capture = yield* authority.captureInsertion({
            ...target,
            beforeRaw: Option.some("{}"),
            eligible: true,
          });
          yield* fs.writeFileString(file, first);
          yield* authority.recordInsertion({ createdDirectories: [], capture, afterRaw: first });
          yield* fs.symlink("native.json", alias);
          expect(
            Option.isNone(
              yield* authority.resolveInsertion({ ...target, raw: first, aliases: [alias] }),
            ),
          ).toBe(true);
          const foreign = '{"owned":1,"foreign":2}';
          yield* fs.writeFileString(file, foreign);
          const next = yield* authority.captureInsertion({
            ...target,
            beforeRaw: Option.some(foreign),
            eligible: false,
          });
          const after = '{"owned":3,"foreign":2}';
          yield* fs.writeFileString(file, after);
          yield* authority.recordInsertion({
            createdDirectories: [],
            capture: next,
            afterRaw: after,
          });
          expect(Option.isNone(yield* authority.resolveInsertion({ ...target, raw: after }))).toBe(
            true,
          );
          expect(yield* authority.retireInsertion({ ...target, raw: after, empty: true })).toBe(
            false,
          );
        }).pipe(Effect.provide(authorityLayer(root)));
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("revalidates actual publication bytes before persisting proof", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const file = path.join(root, "native.json");
      yield* Effect.gen(function* () {
        const authority = yield* NativeWriteAuthority;
        const capture = yield* authority.captureInsertion({
          path: file,
          unit: "server:first",
          beforeRaw: Option.none(),
          eligible: true,
        });
        yield* fs.writeFileString(file, "foreign");
        expect(
          (yield* authority
            .recordInsertion({ createdDirectories: [], capture, afterRaw: '{"owned":1}' })
            .pipe(Effect.result))._tag,
        ).toBe("Failure");
        expect((yield* readContainerReceipts(path.join(root, ".axm"))).entries).toEqual([]);
      }).pipe(Effect.provide(authorityLayer(root)));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});
