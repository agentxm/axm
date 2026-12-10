import {
  CanonicalNativePath,
  NativeLocationError,
  resolveNativeReferent,
} from "./native-address.js";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { CanonicalNativePathLive } from "./live.js";
import { captureNativeLocationSet, withNativeLocationSpellings } from "./native-location-set.js";
import { observationViewLayer } from "./observation-view.js";

// The live canonical-spelling port exists only on these hosts.
const hostCanonicalPath = process.platform === "linux" || process.platform === "darwin";

describe("finite native location observations", () => {
  it.effect("a new phase detects retargeted aliases and absent entries becoming present", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
      const first = path.join(root, "first");
      const second = path.join(root, "second");
      const alias = path.join(root, "alias");
      const target = path.join(alias, "config.json");
      const previouslyAbsent = path.join(first, "later.json");
      yield* fs.makeDirectory(first);
      yield* fs.makeDirectory(second);
      yield* fs.symlink(first, alias);
      const capture = captureNativeLocationSet({
        entries: [target, alias, previouslyAbsent],
        referents: [alias],
      });
      const before = yield* capture;
      yield* fs.remove(alias);
      yield* fs.symlink(second, alias);
      yield* fs.writeFileString(path.join(second, "config.json"), "{}");
      yield* fs.writeFileString(previouslyAbsent, "{}");
      const after = yield* capture;
      expect((yield* before.entry(target)).kind).toBe("absent");
      expect((yield* before.entry(target)).entryPath).toBe(path.join(first, "config.json"));
      expect((yield* after.entry(target)).kind).toBe("file");
      expect((yield* after.entry(target)).entryPath).toBe(path.join(second, "config.json"));
      expect((yield* before.entry(alias)).linkTarget).toBe(first);
      expect((yield* after.entry(alias)).linkTarget).toBe(second);
      expect((yield* before.entry(previouslyAbsent)).kind).toBe("absent");
      expect((yield* after.entry(previouslyAbsent)).kind).toBe("file");
      expect(yield* before.referent(alias)).toBe(first);
      expect(yield* after.referent(alias)).toBe(second);
      expect((yield* after.entry(path.join(root, "uncaptured")).pipe(Effect.result))._tag).toBe(
        "Failure",
      );
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "a directly selected Skill directory supplies only a matching link spelling and a retarget during inspection is followed live",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const output = path.join(root, "agent"),
          first = path.join(root, "first"),
          second = path.join(root, "second");
        const link = path.join(output, "active"),
          chain = path.join(root, "chain");
        for (const directory of [output, first, second]) yield* fs.makeDirectory(directory);
        yield* fs.symlink(first, chain);
        yield* fs.symlink(path.relative(output, first), link);
        const lookups: string[] = [],
          stats: string[] = [];
        let redirect = false;
        const port: FileSystem.FileSystem = {
          ...fs,
          stat: (file) => Effect.sync(() => stats.push(file)).pipe(Effect.andThen(fs.stat(file))),
          readLink: (file) =>
            fs.readLink(file).pipe(
              Effect.tap(() =>
                Effect.gen(function* () {
                  if (redirect && file === link) {
                    redirect = false;
                    yield* fs.remove(link);
                    yield* fs.symlink(second, link);
                  }
                }),
              ),
            ),
        };
        const resolve = (file: string) =>
          Effect.sync(() => lookups.push(file)).pipe(
            Effect.andThen(fs.realPath(file)),
            Effect.mapError(
              (cause) => new NativeLocationError({ target: file, reason: "unreadable", cause }),
            ),
          );
        const host = Object.assign((file: string) => resolve(file), {
          fileSystem: port,
          spellsDirectDirectoryLinks: true as const,
        });
        const constrained = Object.assign((file: string) => resolve(file), {
          fileSystem: port,
          spellsAncestors: true as const,
        });
        const capture = (native: typeof constrained | typeof host) =>
          captureNativeLocationSet({
            entries: [link],
            linkedDirectories: new Set([first, chain]),
          }).pipe(
            Effect.provideService(FileSystem.FileSystem, port),
            Effect.provideService(CanonicalNativePath, native),
          );
        const initial = yield* (yield* capture(host)).entry(link);
        expect(initial).toMatchObject({
          kind: "symlink",
          linkTarget: path.relative(output, first),
          referentPath: first,
        });
        expect(lookups.splice(0)).not.toContain(link);
        expect(stats.splice(0).filter((file) => file === link)).toHaveLength(1);
        expect(yield* (yield* capture(constrained)).entry(link)).toEqual(initial);
        expect(lookups.splice(0)).toContain(link);
        redirect = true;
        expect((yield* (yield* capture(host)).entry(link)).referentPath).toBe(second);
        expect(lookups.splice(0)).toContain(link);
        yield* fs.remove(link);
        yield* fs.symlink(chain, link);
        expect((yield* (yield* capture(host)).entry(link)).referentPath).toBe(first);
        expect(lookups.splice(0)).toContain(link);
        yield* fs.remove(first);
        expect((yield* (yield* capture(host)).entry(link)).referentPath).toBeUndefined();
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "optional native files share their physical parent and a fresh capture follows a redirected directory and newly introduced file link",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const base = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const root = path.join(base, "workspace");
        const first = path.join(base, "first");
        const second = path.join(base, "second");
        for (const dir of [root, first, second]) yield* fs.makeDirectory(dir);
        const agent = path.join(root, ".agent");
        yield* fs.symlink(first, agent);
        const optional = path.join(agent, "optional.json");
        const other = path.join(agent, "other.json");
        const witness = path.join(root, "settings.json");
        yield* fs.writeFileString(witness, "{}");
        const checked: string[] = [];
        const listed: string[] = [];
        const statuses: string[] = [];
        const count = <A, E>(file: string, read: Effect.Effect<A, E>) =>
          Effect.sync(() => checked.push(file)).pipe(Effect.andThen(read));
        const port: FileSystem.FileSystem = {
          ...fs,
          lstat: (file) =>
            Effect.sync(() => statuses.push(file)).pipe(Effect.andThen(fs.lstat(file))),
          readDirectory: (file, options) =>
            Effect.sync(() => listed.push(file)).pipe(
              Effect.andThen(fs.readDirectory(file, options)),
            ),
          realPath: (file) => count(file, fs.realPath(file)),
          readLink: (file) => count(file, fs.readLink(file)),
        };
        const observe = captureNativeLocationSet({
          workspaceRoot: root,
          referents: [optional, other, witness],
        }).pipe(Effect.provideService(FileSystem.FileSystem, port));
        const initial = yield* observe;
        expect(yield* initial.referent(optional)).toBe(path.join(first, "optional.json"));
        expect(initial.isAbsentReferent?.(other)).toBe(true);
        expect(checked).not.toContain(optional);
        expect(checked).not.toContain(other);
        expect(statuses.filter((file) => file === optional)).toHaveLength(1);
        expect(listed).not.toContain(agent);

        yield* fs.remove(agent);
        yield* fs.symlink(second, agent);
        yield* fs.symlink(witness, path.join(second, "optional.json"));
        const fresh = yield* observe;
        expect(fresh.isAbsentReferent?.(optional)).toBe(false);
        expect(yield* fresh.referent(optional)).toBe(witness);
        expect(yield* fresh.referent(other)).toBe(path.join(second, "other.json"));
        expect(checked).toContain(optional);
        expect(checked).not.toContain(other);
        expect(statuses.filter((file) => file === optional)).toHaveLength(2);
        expect(listed).not.toContain(agent);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("captures remain bound to their selected filesystem view", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
      const live = path.join(root, "live");
      const staged = path.join(root, "staged");
      yield* fs.makeDirectory(live);
      yield* fs.makeDirectory(staged);
      yield* fs.writeFileString(path.join(live, "config.json"), "{}");
      const liveTarget = path.join(live, "config.json");
      const stagedTarget = path.join(staged, "config.json");
      const working = yield* captureNativeLocationSet({ entries: [liveTarget] });
      const index = yield* captureNativeLocationSet({ entries: [stagedTarget, liveTarget] }).pipe(
        Effect.provide(
          observationViewLayer({
            kind: "git-index",
            readRoot: staged,
            displayRoot: live,
            fingerprint: "captured-index",
          }),
        ),
      );
      expect((yield* working.entry(liveTarget)).kind).toBe("file");
      expect((yield* index.entry(stagedTarget)).kind).toBe("absent");
      expect((yield* index.entry(liveTarget).pipe(Effect.result))._tag).toBe("Failure");
      expect((yield* working.entry(liveTarget)).kind).toBe("file");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect.skipIf(!hostCanonicalPath)(
    "a new capture observes a directory recreated under the same canonical spelling",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs
          .makeTempDirectoryScoped()
          .pipe(Effect.flatMap(resolveNativeReferent));
        const directory = path.join(root, "directory");
        const target = path.join(directory, "config.json");
        yield* fs.makeDirectory(directory);
        const capture = captureNativeLocationSet({ entries: [directory, target] }).pipe(
          Effect.provide(CanonicalNativePathLive),
        );
        const before = yield* capture;
        yield* fs.rename(directory, path.join(root, "previous"));
        yield* fs.makeDirectory(directory);
        const after = yield* capture;
        const previous = yield* before.entry(directory);
        const current = yield* after.entry(directory);
        expect(current.entryPath).toBe(directory);
        expect(current.kind).toBe("directory");
        expect(current.inode).toBeDefined();
        expect(current.inode).not.toBe(previous.inode);
        expect((yield* after.entry(target)).entryPath).toBe(target);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});

it.effect(
  "one searched workspace directory settles missing optional native paths and a new capture follows an introduced alias",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const base = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(resolveNativeReferent));
      const root = path.join(base, "workspace");
      yield* fs.makeDirectory(root);
      const external = path.join(base, "outside");
      yield* fs.makeDirectory(external);
      const file = path.join(external, "settings.json");
      yield* fs.writeFileString(file, "{}");
      const one = path.join(root, ".one", "settings.json");
      const two = path.join(root, ".two", "settings.json");
      const checks: string[] = [];
      let listings = 0;
      const port = {
        ...fs,
        lstat: (target: string) =>
          Effect.sync(() => {
            checks.push(target);
          }).pipe(Effect.andThen(fs.lstat(target))),
        realPath: (target: string) =>
          Effect.sync(() => {
            checks.push(target);
          }).pipe(Effect.andThen(fs.realPath(target))),
        readLink: (target: string) =>
          Effect.sync(() => {
            checks.push(target);
          }).pipe(Effect.andThen(fs.readLink(target))),
        readDirectory: (target: string, options?: Parameters<typeof fs.readDirectory>[1]) =>
          Effect.sync(() => {
            if (target === root) listings++;
          }).pipe(Effect.andThen(fs.readDirectory(target, options))),
      };
      const capture = captureNativeLocationSet({
        workspaceRoot: root,
        entries: [one, two, file],
        referents: [one, two],
      }).pipe(Effect.provideService(FileSystem.FileSystem, port));
      const initial = yield* capture;
      expect((yield* initial.entry(one)).kind).toBe("absent");
      expect((yield* initial.entry(two)).referentPath).toBe(two);
      expect((yield* initial.entry(file)).kind).toBe("file");
      expect(yield* initial.referent(one)).toBe(one);
      expect(
        checks.filter(
          (target) =>
            target.startsWith(path.join(root, ".one")) ||
            target.startsWith(path.join(root, ".two")),
        ),
      ).toEqual([]);
      expect(checks).toContain(file);
      expect(listings).toBeGreaterThan(0);
      yield* fs.symlink(external, path.join(root, ".one"));
      const after = yield* capture;
      expect((yield* after.entry(one)).referentPath).toBe(file);
      expect(yield* after.referent(one)).toBe(file);
      expect((yield* initial.entry(one)).kind).toBe("absent");
    }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect(
  "existing-only inventory proves missing names without resolving a future address and observes an introduced alias",
  () =>
    Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
      const first = path.join(root, "a", "native");
      const second = path.join(root, "b", "native");
      const actual = path.join(root, "present");
      const resolutions: string[] = [];
      const port = FileSystem.make({
        ...host,
        realPath: (target) =>
          Effect.sync(() => resolutions.push(target)).pipe(Effect.andThen(host.realPath(target))),
      });
      const capture = captureNativeLocationSet({
        workspaceRoot: root,
        referents: [first, second],
        existingReferentsOnly: true,
      }).pipe(Effect.provideService(FileSystem.FileSystem, port));
      const missing = yield* capture;
      expect(missing.isAbsentReferent(first)).toBe(true);
      expect(missing.isAbsentReferent(second)).toBe(true);
      expect(resolutions).toEqual([]);
      expect((yield* missing.referent(first).pipe(Effect.result))._tag).toBe("Failure");
      yield* host.makeDirectory(actual);
      yield* host.makeDirectory(path.join(actual, "native"));
      yield* host.symlink(actual, path.join(root, "a"));
      const next = yield* capture;
      expect(next.isAbsentReferent(first)).toBe(false);
      expect(yield* next.referent(first)).toBe(path.join(actual, "native"));
      expect(next.isAbsentReferent(second)).toBe(true);
      expect(missing.isAbsentReferent(first)).toBe(true);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);

it.effect(
  "grouping and resolving selected native children share their live physical parent only inside one inventory",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const base = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const parent = path.join(base, "agents");
      const moved = path.join(base, "moved");
      const storage = path.join(base, "store");
      const selected = path.join(parent, "review");
      yield* fs.makeDirectory(parent);
      yield* fs.makeDirectory(storage);
      yield* fs.symlink(storage, selected);
      const calls: string[] = [];
      const canonical = Object.assign(
        (target: string) =>
          Effect.suspend(() => {
            calls.push(target);
            return fs.realPath(target).pipe(Effect.orElseSucceed(() => undefined));
          }),
        { fileSystem: fs },
      );
      const capture = Effect.gen(function* () {
        const grouped = yield* captureNativeLocationSet({ referents: [parent] });
        const physical = yield* grouped.referent(parent);
        const entries = yield* captureNativeLocationSet({
          entries: [path.join(physical, "review")],
        });
        return yield* entries.entry(path.join(physical, "review"));
      });
      yield* Effect.gen(function* () {
        const retained = yield* withNativeLocationSpellings(
          Effect.gen(function* () {
            expect((yield* capture).entryPath).toBe(selected);
            expect(calls.filter((file) => file === parent)).toHaveLength(1);
            return yield* CanonicalNativePath;
          }),
        );
        yield* fs.rename(parent, moved);
        yield* fs.symlink(moved, parent);
        calls.length = 0;
        expect(
          (yield* capture.pipe(Effect.provideService(CanonicalNativePath, retained))).entryPath,
        ).toBe(path.join(moved, "review"));
        expect(calls).toContain(parent);
      }).pipe(Effect.provideService(CanonicalNativePath, canonical));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
);
