import {
  changedWorkspaceContent,
  workspaceContentQuery,
  workspaceQuery,
} from "@agentxm/workspace-kernel/workspace-state";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { LocalInspection } from "../index.js";
import { makeAuthoredExtensionFixture } from "../testing.js";

it.effect(
  "reports read-time changes instead of presenting captured bytes as a consistent snapshot",
  () => {
    const fixture = makeAuthoredExtensionFixture("skill");
    return Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      let changed = false;
      const moving: FileSystem.FileSystem = {
        ...fs,
        readFile: (file) =>
          Effect.gen(function* () {
            const bytes = yield* fs.readFile(file);
            if (!changed && file === `${fixture.root}/skills/example/skill.json`) {
              changed = true;
              fixture.writeFile(
                "skills/example/skill.json",
                JSON.stringify({
                  type: "skill",
                  owner: "@acme",
                  name: "example",
                  version: "2.0.0",
                  description: "Source changed while an inspection read was in progress",
                }),
              );
            }
            return bytes;
          }),
      };
      const result = yield* fixture
        .provide(LocalInspection.query({ selection: { kind: "all" }, types: ["skill"] }))
        .pipe(Effect.provideService(FileSystem.FileSystem, moving));
      expect(result.observationDiagnostics).toContainEqual(
        expect.objectContaining({
          code: "inspection-read-changed",
          path: `${fixture.root}/skills/example/skill.json`,
        }),
      );
      expect(result.coverage.state).toBe("partial");
    }).pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  },
);

it.effect(
  "compatible content queries share alias bytes and strict inspection sees a changed referent",
  () => {
    const fixture = makeAuthoredExtensionFixture("skill");
    return Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.realPath(fixture.root);
      const original = root + "/original";
      const other = root + "/replacement";
      const alias = root + "/alias";
      yield* fs.writeFileString(original, "one");
      yield* fs.writeFileString(other, "two");
      yield* fs.symlink(original, alias);
      const reads: string[] = [];
      const resolved: string[] = [];
      const stats: string[] = [];
      const counted = FileSystem.make({
        ...fs,
        realPath: (file) =>
          Effect.suspend(() => {
            if (file === original || file === alias) resolved.push(file);
            return fs.realPath(file);
          }),
        stat: (file) =>
          Effect.suspend(() => {
            if (file === original || file === other) stats.push(file);
            return fs.stat(file);
          }),
        readFile: (file) =>
          Effect.suspend(() => {
            if (file === original || file === other) reads.push(file);
            return fs.readFile(file);
          }),
      });
      yield* fixture.provide(
        workspaceQuery(
          Effect.gen(function* () {
            const readText = (name: string) =>
              Effect.flatMap(FileSystem.FileSystem, (port) => port.readFileString(name));
            const values = yield* Effect.all(
              [
                workspaceContentQuery("capture")(readText(original)),
                workspaceContentQuery("capture")(readText(alias)),
                workspaceContentQuery("capture")(readText(alias)),
              ],
              { concurrency: 3 },
            );
            expect(values).toEqual(["one", "one", "one"]);
            expect(yield* readText(alias)).toBe("one");
            expect(resolved.sort()).toEqual([original, alias].sort());
            // One initial physical identity plus one independent post-read identity.
            expect(stats).toEqual([original, original]);
            expect(reads).toEqual([original]);
            yield* fs.remove(alias);
            yield* fs.symlink(other, alias);
            yield* workspaceContentQuery("revalidate")(
              Effect.gen(function* () {
                expect(yield* readText(alias)).toBe("two");
                expect(yield* changedWorkspaceContent).toEqual([alias]);
                expect(yield* readText(other)).toBe("two");
                // A different selected port has its own read identities and diagnostics.
                const nested = yield* workspaceContentQuery("capture")(
                  Effect.gen(function* () {
                    expect(yield* readText(original)).toBe("one");
                    return yield* changedWorkspaceContent;
                  }),
                ).pipe(Effect.provideService(FileSystem.FileSystem, fs));
                expect(nested).toEqual([]);
                expect(yield* changedWorkspaceContent).toEqual([alias]);
              }),
            );
            expect(reads).toEqual([original, other]);
          }),
        ).pipe(Effect.provideService(FileSystem.FileSystem, counted)),
      );
    }).pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  },
);

it.effect(
  "a stricter check reads bytes again when size and mtime cannot distinguish an edit",
  () => {
    const fixture = makeAuthoredExtensionFixture("skill");
    return Effect.gen(function* () {
      const host = yield* FileSystem.FileSystem;
      const file = (yield* host.realPath(fixture.root)) + "/subject.txt";
      const fixed = new Date("2020-01-02T00:00:00Z");
      yield* host.writeFileString(file, "one");
      yield* host.utimes(file, fixed, fixed);
      let reads = 0;
      const counted = FileSystem.make({
        ...host,
        readFile: (name) =>
          Effect.suspend(() => {
            if (name === file) reads++;
            return host.readFile(name);
          }),
      });
      const read = Effect.flatMap(FileSystem.FileSystem, (fs) => fs.readFileString(file));
      yield* fixture.provide(
        workspaceContentQuery("capture")(
          Effect.gen(function* () {
            expect(yield* read).toBe("one");
            expect(reads).toBe(1);
            yield* host.writeFileString(file, "two");
            yield* host.utimes(file, fixed, fixed);
            yield* workspaceContentQuery("revalidate")(
              Effect.gen(function* () {
                expect(yield* Effect.all([read, read], { concurrency: 2 })).toEqual(["two", "two"]);
                expect(yield* changedWorkspaceContent).toEqual([file]);
                expect(reads).toBe(2);
              }),
            );
            // A later reader in the enclosing operation sees the newly admitted bytes.
            expect(yield* read).toBe("two");
            expect(reads).toBe(2);
            yield* host.writeFileString(file, "new");
            expect(yield* workspaceContentQuery("revalidate")(read)).toBe("new");
            expect(yield* read).toBe("new");
            expect(reads).toBe(3);
          }),
        ).pipe(Effect.provideService(FileSystem.FileSystem, counted)),
      );
    }).pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  },
);
