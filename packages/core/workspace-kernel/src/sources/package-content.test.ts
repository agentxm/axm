import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, it, expect } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Stream from "effect/Stream";
import * as Result from "effect/Result";
import { withoutNativeIo } from "@agentxm/test-support";
import { MAX_ACQUIRED_TREE_BYTES, MAX_ACQUIRED_TREE_ENTRIES } from "../acquisition/index.js";
import { CanonicalNativePath } from "../locations/index.js";
import { memoryPackageAdapter } from "./testing.js";
import { PackageContentAdapters, stagePackageContent } from "./stage-package-content.js";
import { packageFailure, type PackageResources } from "./package-content.js";
import { npmPackageContent } from "./npm-package-content.js";

const testPackage = {
  type: "generic" as const,
  key: "team/widgets/widget-kit",
  name: "widget-kit",
  version: "r42",
  files: { "skills/review/SKILL.md": "# Review", "skills/review/asset": "private data" },
};
const entry = "skills/review";
const interrupted = Stream.fromEffect(Effect.interrupt);
const invalidCases: ReadonlyArray<{
  name: string;
  reason: string;
  change: (base: PackageResources) => Partial<PackageResources>;
}> = [
  {
    name: "truncated listing",
    reason: "incomplete",
    change: () => ({
      list: () =>
        Stream.concat(
          Stream.succeed("SKILL.md"),
          Stream.fail(packageFailure(entry, "incomplete", "Listing interrupted")),
        ),
    }),
  },
  {
    name: "listed file missing",
    reason: "changed",
    change: () => ({ list: () => Stream.succeed("removed") }),
  },
  {
    name: "unreadable asset",
    reason: "unreadable",
    change: () => ({ read: () => Stream.fail(packageFailure(entry, "unreadable", "Cannot read")) }),
  },
  {
    name: "duplicate entries",
    reason: "unsafe",
    change: () => ({ list: () => Stream.make("SKILL.md", "SKILL.md") }),
  },
  {
    name: "normalization collision",
    reason: "unsafe",
    change: () => ({ list: () => Stream.make("A", "a") }),
  },
  {
    name: "traversal",
    reason: "unsafe",
    change: () => ({ list: () => Stream.succeed("../sibling") }),
  },
  {
    name: "link escape",
    reason: "unsafe",
    change: (base) => ({
      inspect: (path) =>
        path.endsWith("/asset")
          ? Effect.succeed({ kind: "link", target: "../outside" })
          : base.inspect(path),
    }),
  },
  {
    name: "understated length",
    reason: "changed",
    change: () => ({ read: () => Stream.succeed(new Uint8Array(42)) }),
  },
  {
    name: "over-budget stream",
    reason: "limit",
    change: () => ({ read: () => Stream.succeed(new Uint8Array(MAX_ACQUIRED_TREE_BYTES + 1)) }),
  },
  {
    name: "excess entries",
    reason: "limit",
    change: () => ({
      list: () => Stream.range(0, MAX_ACQUIRED_TREE_ENTRIES + 1).pipe(Stream.map(String)),
    }),
  },
  {
    name: "interruption",
    reason: "interrupted",
    change: () => ({ read: () => Stream.concat(Stream.succeed(new Uint8Array(1)), interrupted) }),
  },
];

describe("Scoped package reads", () => {
  it.effect.each(invalidCases)("releases the provider and scratch on $name", ({ change, reason }) =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const scratch = yield* fs.makeTempDirectoryScoped();
      const { adapter, stats } = memoryPackageAdapter({
        ...testPackage,
        resources: (base) => ({ ...base, ...change(base) }),
      });
      const result = yield* stagePackageContent(
        "/no-project",
        "generic",
        testPackage.key,
        entry,
      ).pipe(
        Effect.provideService(PackageContentAdapters, [adapter]),
        Effect.provideService(FileSystem.FileSystem, {
          ...fs,
          makeTempDirectoryScoped: (options) =>
            fs.makeTempDirectoryScoped({ ...options, directory: scratch }),
        }),
        Effect.result,
        Effect.exit,
      );
      if (reason === "interrupted") expect(Exit.hasInterrupts(result)).toBe(true);
      else {
        if (!Exit.isSuccess(result) || !Result.isFailure(result.value))
          throw new Error("Expected a typed refusal");
        expect(result.value.failure.cause).toMatchObject({ _tag: "PackageContentError", reason });
      }
      expect(stats).toMatchObject({ opened: 1, closed: 1 });
      expect(yield* fs.readDirectory(scratch)).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "observes an entire virtual selection without any filesystem, process or network port",
    () =>
      withoutNativeIo(
        Effect.gen(function* () {
          const { adapter } = memoryPackageAdapter(testPackage);
          const [observation] = yield* adapter.detect("no-source-directory");
          if (observation?.resolution.state !== "resolved" || !observation.resolution.open)
            throw new Error("Missing virtual content");
          const view = yield* observation.resolution.open;
          expect(yield* view.list(".")).toEqual(["skills"]);
          expect(yield* view.list("skills")).toEqual(["review"]);
          expect(yield* view.list(entry)).toEqual(["SKILL.md", "asset"]);
          for (const [name, text] of Object.entries(testPackage.files))
            expect(yield* view.readText(name)).toBe(text);
        }).pipe(
          Effect.scoped,
          Effect.provideService(FileSystem.FileSystem, FileSystem.makeNoop({})),
          Effect.provide(Path.layer),
        ),
      ),
  );

  it.effect("refuses a retargeted dependency before opening its payload", () =>
    Effect.gen(function* () {
      const { adapter, stats } = memoryPackageAdapter(testPackage);
      for (const expected of [
        { identity: "pkg:generic/another-package" },
        { snapshot: "pkg:generic/widget-kit@r41" },
      ]) {
        const error = yield* stagePackageContent(
          "ignored",
          "generic",
          testPackage.key,
          entry,
          expected,
        ).pipe(Effect.provideService(PackageContentAdapters, [adapter]), Effect.flip);
        expect(error.category).toBe("conflict");
        expect(stats.opened).toBe(0);
      }
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("ends access before releasing the staged bytes and refuses absent providers", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const { adapter, stats } = memoryPackageAdapter(testPackage);
      const stage = stagePackageContent("/no-project", "generic", testPackage.key, entry);
      const directory = yield* Effect.scoped(
        Effect.gen(function* () {
          const result = yield* stage.pipe(
            Effect.provideService(PackageContentAdapters, [adapter]),
          );
          expect(stats).toMatchObject({ opened: 1, closed: 1 });
          expect(result).toMatchObject({
            entries: 2,
            bytes: 20,
            purl: { type: "generic", version: "r42" },
          });
          expect(yield* fs.readFileString(path.join(result.directory, "SKILL.md"))).toBe(
            "# Review",
          );
          return result.directory;
        }),
      );
      expect(yield* fs.exists(directory)).toBe(false);
      for (const adapters of [
        [],
        [adapter, adapter],
        [memoryPackageAdapter({ ...testPackage, metadataOnly: true }).adapter],
      ]) {
        const refused = yield* stage.pipe(
          Effect.provideService(PackageContentAdapters, adapters),
          Effect.flip,
        );
        expect(refused.cause).toMatchObject({ reason: "unsupported" });
      }
      expect(stats).toMatchObject({ opened: 1, closed: 1 });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});

describe("Direct npm package resources", () => {
  it.effect.each([true, false])(
    "rejects folded entry and directory aliases with native spelling available (%s)",
    (native) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const project = yield* fs.makeTempDirectoryScoped();
        const root = path.join(project, "node_modules/tools");
        yield* fs.makeDirectory(path.join(root, "skills"), { recursive: true });
        yield* fs.writeFileString(
          path.join(project, "package.json"),
          JSON.stringify({ dependencies: { tools: "*" } }),
        );
        yield* fs.writeFileString(
          path.join(root, "package.json"),
          JSON.stringify({ name: "tools", version: "1.0.0" }),
        );
        yield* fs.writeFileString(path.join(root, "skills/skill.md"), "# Review");
        const actual = (file: string) =>
          file.replace("SKILL.md", "skill.md").replace("Skills", "skills");
        const folded = { ...fs, lstat: (file: string) => fs.lstat(actual(file)) };
        const canonical = Object.assign((file: string) => Effect.succeed(actual(file)), {
          fileSystem: folded,
        });
        yield* Effect.gen(function* () {
          const [observed] = yield* npmPackageContent.detect(project);
          if (observed?.resolution.state !== "resolved" || !observed.resolution.open)
            throw new Error("Expected installed package");
          const content = yield* observed.resolution.open;
          for (const name of ["Skills", "skills/SKILL.md"])
            expect((yield* Effect.flip(content.inspect(name))).reason).toBe("unsafe");
          expect(yield* content.readText("skills/skill.md")).toBe("# Review");
        }).pipe(
          Effect.provideService(FileSystem.FileSystem, folded),
          Effect.provideService(CanonicalNativePath, native ? canonical : undefined),
        );
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "respects shadowing, aliases, linked instances, precedence and exact installed identities",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const project = path.join(root, "app");
        const write = (relative: string, value: unknown) =>
          Effect.gen(function* () {
            const target = path.join(root, relative);
            yield* fs.makeDirectory(target, { recursive: true });
            yield* fs.writeFileString(path.join(target, "package.json"), JSON.stringify(value));
          });
        yield* write("app", {
          peerDependencies: { peer: "*", dup: "*" },
          devDependencies: { dev: "^1", dup: "*" },
          dependencies: {
            "@team/lib": "^1",
            dup: "*",
            alias: "npm:@team/lib@^1",
            shadow: "^1",
            local: "file:../local",
            self: "file:.",
            workspace: "workspace:*",
          },
          optionalDependencies: { absent: "1.0.0", dup: "npm:@team/lib@^1" },
        });
        for (const name of ["peer", "dev", "shadow", "@team/lib", "transitive"])
          yield* write("node_modules/" + name, { name, version: "1.2.3" });
        yield* write("local", { name: "@team/utilities", version: "1.2.3" });
        yield* write("app/node_modules/shadow", { name: "wrong", version: "1.0.0" });
        yield* write("app/node_modules/dup", { name: "@team/lib", version: "1.2.3" });
        yield* fs.symlink(
          path.join(root, "node_modules/@team/lib"),
          path.join(project, "node_modules/alias"),
        );
        yield* fs.symlink(path.join(root, "local"), path.join(project, "node_modules/workspace"));
        const result = yield* npmPackageContent.detect(project);
        const resolved = result.flatMap(({ declaration, purl, resolution }) =>
          resolution.state === "resolved"
            ? [{ key: declaration.name, purl, id: resolution.instance }]
            : [],
        );
        expect(resolved.map((r) => r.key).sort()).toEqual([
          "@team/lib",
          "alias",
          "dev",
          "dup",
          "local",
          "peer",
          "workspace",
        ]);
        const instance = (key: string) => resolved.find((r) => r.key === key)?.id;
        expect(instance("@team/lib")).toBe(instance("alias"));
        expect(instance("workspace")).toBe(instance("local"));
        expect(instance("alias")).not.toBe(instance("dup"));
        expect(resolved.every((r) => r.purl.version === "1.2.3")).toBe(true);
        expect(result.find((r) => r.declaration.name === "absent")?.resolution).toEqual({
          state: "unavailable",
        });
        for (const key of ["self", "shadow"])
          expect(result.find((r) => r.declaration.name === key)?.resolution).toMatchObject({
            state: "unavailable",
            reason: expect.any(String),
          });
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "refuses state, redirected parents and entry files but preserves contained assets and modes",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const project = yield* fs.makeTempDirectoryScoped();
        const root = path.join(project, "node_modules/widget-kit");
        const skill = path.join(root, "skills/review");
        yield* fs.makeDirectory(skill, { recursive: true });
        yield* fs.writeFileString(
          path.join(project, "package.json"),
          JSON.stringify({ dependencies: { "widget-kit": "^3" } }),
        );
        yield* fs.writeFileString(
          path.join(root, "package.json"),
          JSON.stringify({ name: "widget-kit", version: "3.2.0" }),
        );
        yield* fs.makeDirectory(path.join(root, ".git"));
        yield* fs.symlink("skills", path.join(root, "linked"));
        yield* fs.writeFileString(path.join(skill, "asset"), "# Review");
        yield* fs.chmod(path.join(skill, "asset"), 0o755);
        yield* fs.symlink("." + path.sep + "asset", path.join(skill, "SKILL.md"));
        const stage = (relative: string) =>
          stagePackageContent(project, "npm", "widget-kit", relative).pipe(
            Effect.provideService(PackageContentAdapters, [npmPackageContent]),
          );
        for (const relative of [".", "linked/review", "skills/review", "skills/../review"]) {
          const refused = yield* Effect.flip(stage(relative));
          expect(refused.category).toBe("validation");
        }
        yield* fs.rename(path.join(skill, "SKILL.md"), path.join(skill, "alias"));
        yield* fs.writeFileString(path.join(skill, "SKILL.md"), "# Review");
        const captured = yield* stage("skills/review");
        expect(captured).toMatchObject({ entries: 3, bytes: 23, fallbackName: "review" });
        expect((yield* fs.stat(path.join(captured.directory, "asset"))).mode & 0o777).toBe(0o755);
        expect(yield* fs.readLink(path.join(captured.directory, "alias"))).toBe("./asset");
        expect(yield* fs.readFileString(path.join(captured.directory, "alias"))).toBe("# Review");
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
