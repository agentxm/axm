import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as nodePath from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as FileSystem from "effect/FileSystem";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";
import { vi } from "vitest";
import { NetworkDisabled } from "@agentxm/host-primitives";
import { makeRecordingFileSystem } from "@agentxm/test-support";
import {
  computeExtensionPathsForLayout,
  WorkspaceLocation,
  workspaceQuery,
} from "@agentxm/workspace-kernel/workspace-state";
import { makeInstallWorld } from "../../testing/install-world.js";

import type { GitSource } from "@agentxm/extension-model/unstable/sources/types";
import {
  SourceHostProviders,
  pinGitLocatorSelection,
  resolveSource,
} from "@agentxm/workspace-kernel/sources";
import { writeLocalSkillPackage } from "../../testing/local-packages.js";

const git = (directory: string, args: ReadonlyArray<string>): string =>
  execFileSync("git", args, { cwd: directory, encoding: "utf8" }).trim();

const repository = () => {
  const root = fs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-git-discovery-"));
  const source = nodePath.join(root, "source");
  const bare = nodePath.join(root, "remote.git");
  fs.mkdirSync(source);
  writeLocalSkillPackage(source, { name: "first" });
  writeLocalSkillPackage(source, { name: "second" });
  git(source, ["init", "--quiet", "--initial-branch=main"]);
  git(source, ["config", "user.email", "test@example.com"]);
  git(source, ["config", "user.name", "Test"]);
  git(source, ["add", "."]);
  git(source, ["commit", "--quiet", "-m", "initial"]);
  const accepted = git(source, ["rev-parse", "HEAD"]);
  git(root, ["clone", "--quiet", "--bare", source, bare]);
  return {
    accepted,
    bare,
    source: {
      type: "git",
      url: pathToFileURL(bare),
      ref: Option.none(),
      subPath: Option.none(),
    } satisfies GitSource,
    advance: () => {
      fs.appendFileSync(nodePath.join(source, "vendor", "first", "src", "SKILL.md"), "Updated.\n");
      git(source, ["add", "."]);
      git(source, ["commit", "--quiet", "-m", "updated"]);
      git(source, ["push", "--quiet", bare, "main"]);
      return git(source, ["rev-parse", "HEAD"]);
    },
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
};

const options = {
  type: "skill",
  names: [],
  owner: Option.none(),
  versionRange: Option.none(),
} as const;

describe("Git locator source view", () => {
  it.effect("shares a checkout across subpaths and pins a moving ref for one plan", () =>
    Effect.gen(function* () {
      const world = yield* Effect.acquireRelease(
        Effect.sync(() => makeInstallWorld()),
        (value) => Effect.sync(value.cleanup),
      );
      const checkout = yield* world.workspace.provide(
        Effect.scoped(
          Effect.gen(function* () {
            const providers = yield* SourceHostProviders;
            const remote = yield* Effect.acquireRelease(Effect.sync(repository), (created) =>
              Effect.sync(created.cleanup),
            );
            const view = yield* pinGitLocatorSelection(providers);
            const first = { ...remote.source, subPath: Option.some("vendor/first") };
            const second = { ...remote.source, subPath: Option.some("vendor/second") };
            const initial = yield* view.find(first, options);
            expect(initial.map((ref) => ref.name)).toEqual(["first"]);
            if (initial[0]?.refType !== "git-hosted") {
              throw new Error("Expected a Git hosted skill");
            }
            expect(initial[0].gitCommitSha).toBe(remote.accepted);
            const directory = nodePath.dirname(
              nodePath.dirname(fileURLToPath(initial[0].location)),
            );

            const advanced = remote.advance();
            const sibling = yield* view.find(second, options);
            expect(sibling.map((ref) => ref.name)).toEqual(["second"]);
            if (sibling[0]?.refType !== "git-hosted") {
              throw new Error("Expected a Git hosted skill");
            }
            expect(sibling[0].gitCommitSha).toBe(remote.accepted);
            expect(yield* view.find(first, { ...options, names: ["second"] })).toEqual([]);

            const next = yield* pinGitLocatorSelection(providers);
            const refreshed = yield* next.find(first, options);
            if (refreshed[0]?.refType !== "git-hosted") {
              throw new Error("Expected a Git hosted skill");
            }
            expect(refreshed[0].gitCommitSha).toBe(advanced);
            return { directory, afterScope: view.find(first, options) };
          }),
        ),
      );
      expect(fs.existsSync(checkout.directory)).toBe(false);
      expect(yield* Effect.flip(checkout.afterScope)).toMatchObject({
        _tag: "SourceNotResolvable",
        category: "conflict",
        detail: "The Git discovery selection has ended",
      });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});

it.effect(
  "ordinary concurrent Git consumers share the checkout, manifest and Git object probes until a new decision",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        const repo = yield* Effect.acquireRelease(Effect.sync(repository), (value) =>
          Effect.sync(value.cleanup),
        );
        const world = yield* Effect.acquireRelease(
          Effect.sync(() => makeInstallWorld()),
          (value) => Effect.sync(value.cleanup),
        );
        const trace = nodePath.join(world.workspace.root, "native-git.jsonl");
        yield* Effect.acquireRelease(
          Effect.sync(() => vi.stubEnv("GIT_TRACE2_EVENT", trace)),
          () => Effect.sync(() => vi.unstubAllEnvs()),
        );
        const event = Schema.decodeUnknownSync(
          Schema.fromJsonString(
            Schema.Struct({
              event: Schema.String,
              argv: Schema.optional(Schema.Array(Schema.String)),
            }),
          ),
        );
        const commands = () =>
          fs
            .readFileSync(trace, "utf8")
            .trim()
            .split("\n")
            .map((line) => event(line))
            .filter((item) => item.event === "start")
            .map((item) => item.argv ?? []);
        const host = yield* FileSystem.FileSystem;
        const reads: string[] = [];
        let scratchDirectories = 0;
        const counted = FileSystem.make({
          ...host,
          makeTempDirectory: (options) =>
            host.makeTempDirectory(options).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (options?.prefix === "axm-source-discovery-") scratchDirectories++;
                }),
              ),
            ),
          readFile: (name) =>
            Effect.suspend(() => {
              if (name.includes("axm-source-discovery-") && name.endsWith("/skill.json"))
                reads.push(name);
              return host.readFile(name);
            }),
        });
        let directory: string | undefined;
        yield* world.workspace
          .provide(
            Effect.gen(function* () {
              const src = yield* SourceHostProviders;
              const first = { ...repo.source, subPath: Option.some("vendor/first") };
              const read = workspaceQuery(
                Effect.gen(function* () {
                  const [all, selected] = yield* Effect.all(
                    [src.find(first, options), src.find(first, { ...options, names: ["first"] })],
                    { concurrency: 2 },
                  );
                  expect(all.map((item) => item.name)).toEqual(["first"]);
                  expect(selected).toEqual(all);
                  const before = commands().length;
                  const directories = scratchDirectories;
                  const offline = yield* Effect.result(
                    src.find(first, options).pipe(Effect.provideService(NetworkDisabled, true)),
                  );
                  expect(offline).toMatchObject({
                    _tag: "Failure",
                    failure: { detail: expect.stringContaining("network-required") },
                  });
                  expect(commands()).toHaveLength(before);
                  expect(scratchDirectories).toBe(directories);
                  const item = all[0];
                  if (item?.refType !== "git-hosted")
                    throw new Error("Expected a Git-hosted Skill");
                  directory = nodePath.dirname(nodePath.dirname(fileURLToPath(item.location)));
                  return { commit: item.gitCommitSha, tree: item.gitTreeSha };
                }),
              );
              const assess = (expected: string) =>
                Effect.gen(function* () {
                  const tree = git(repo.bare, [
                    "ls-tree",
                    "--format=%(objectname)",
                    expected,
                    "vendor/first",
                  ]);
                  const initial = fs.existsSync(trace) ? commands().length : 0;
                  const previous = reads.length;
                  expect(yield* read).toEqual({ commit: expected, tree });
                  const work = commands().slice(initial);
                  expect(work.filter((args) => args.includes("clone"))).toHaveLength(1);
                  const objectProbes = work.filter(
                    (args) => args.includes("rev-parse") || args.includes("ls-tree"),
                  );
                  expect(objectProbes).toHaveLength(1);
                  expect(objectProbes[0]?.slice(-3)).toEqual([
                    "rev-parse",
                    "HEAD",
                    "HEAD:vendor/first/",
                  ]);
                  expect(reads.slice(previous)).toHaveLength(1);
                  expect(directory !== undefined && fs.existsSync(directory)).toBe(true);
                });
              yield* assess(repo.accepted);
              yield* assess(repo.advance());
            }).pipe(Effect.scoped),
          )
          .pipe(Effect.provideService(FileSystem.FileSystem, counted));
        expect(directory !== undefined && fs.existsSync(directory)).toBe(false);
      }),
    ).pipe(Effect.provide(NodeServices.layer)),
);

it.effect(
  "reads the accepted workspace only for an acquisition at its canonical component path",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        const repo = yield* Effect.acquireRelease(Effect.sync(repository), (value) =>
          Effect.sync(value.cleanup),
        );
        const world = yield* Effect.acquireRelease(
          Effect.sync(() => makeInstallWorld()),
          (value) => Effect.sync(value.cleanup),
        );
        const lockPath = nodePath.join(world.workspace.workspaceRoot, "axm.lock");
        const host = yield* FileSystem.FileSystem;
        let lockReads = 0;
        const port = FileSystem.make({
          ...host,
          readFile: (name) =>
            Effect.suspend(() => {
              if (name === lockPath) lockReads++;
              return host.readFile(name);
            }),
        });
        yield* world.workspace
          .provide(
            Effect.gen(function* () {
              const providers = yield* SourceHostProviders;
              const location = yield* WorkspaceLocation;
              const refs = yield* workspaceQuery(
                providers.find({ ...repo.source, subPath: Option.some("vendor/first") }, options),
              );
              const ref = refs[0];
              if (ref?.refType !== "git-hosted")
                throw new Error("Expected a selected Git component");
              const canonical = computeExtensionPathsForLayout(
                nodePath.join,
                yield* Ref.get(location.layout),
                ref,
                "skills",
                ref.name,
              ).canonicalPath;
              const component = nodePath.resolve(canonical, ref.distribution?.componentPath ?? ".");
              expect(fileURLToPath(ref.location)).not.toBe(component);
              const expected = fs.readFileSync(
                nodePath.join(fileURLToPath(ref.location), "src", "SKILL.md"),
                "utf8",
              );
              fs.writeFileSync(lockPath, "{");
              lockReads = 0;
              for (let consumer = 0; consumer < 2; consumer++) {
                const acquired = yield* providers.acquireForTransition(ref);
                expect(
                  fs.readFileSync(nodePath.join(acquired.directory, "src", "SKILL.md"), "utf8"),
                ).toBe(expected);
              }
              expect(lockReads).toBe(0);
              const rejected = yield* Effect.flip(
                providers.acquireForTransition({ ...ref, location: pathToFileURL(component).href }),
              );
              expect(rejected).toMatchObject({
                _tag: "SourceNotResolvable",
                detail: "Accepted package could not be read",
                cause: { _tag: "LockfileParseError" },
              });
              expect(lockReads).toBe(1);
              expect(fs.readFileSync(lockPath, "utf8")).toBe("{");
            }),
          )
          .pipe(Effect.provideService(FileSystem.FileSystem, port));
      }),
    ).pipe(Effect.provide(NodeServices.layer)),
);

it.effect(
  "a local transition owns its copy, observes a new selection and releases both acquired packages",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        const world = yield* Effect.acquireRelease(
          Effect.sync(() => makeInstallWorld()),
          (item) => Effect.sync(item.cleanup),
        );
        const source = writeLocalSkillPackage(world.workspace.root, { name: "private-source" });
        const entry = "src/SKILL.md";
        const selected = nodePath.join(source, entry);
        const original = fs.readFileSync(selected, "utf8");
        const host = yield* FileSystem.FileSystem;
        const { fileSystem, recording } = makeRecordingFileSystem(host);
        const rootListings = () =>
          recording
            .calls({ path: source })
            .filter(
              ({ method }) => method === "readDirectory" || method === "readDirectoryEntries",
            );
        const acquired = yield* world.workspace
          .provide(
            Effect.scoped(
              Effect.gen(function* () {
                const providers = yield* SourceHostProviders;
                const found = yield* providers.find(yield* resolveSource(source), options);
                const ref = found[0];
                if (ref?.refType !== "local") throw new Error("Expected a local source");
                recording.reset();
                const first = yield* providers.acquireForTransition(ref);
                expect(rootListings()).toHaveLength(1);
                const firstEntry = nodePath.join(first.directory, entry);
                expect(fs.readFileSync(firstEntry, "utf8")).toBe(original);
                fs.writeFileSync(selected, original + "Changed after acquisition.\n");
                expect(fs.readFileSync(firstEntry, "utf8")).toBe(original);
                const second = yield* providers.acquireForTransition(ref);
                expect(rootListings()).toHaveLength(2);
                expect(first.directory).not.toBe(second.directory);
                expect(fs.readFileSync(nodePath.join(second.directory, entry), "utf8")).toBe(
                  original + "Changed after acquisition.\n",
                );
                return [first.directory, second.directory];
              }),
            ),
          )
          .pipe(Effect.provideService(FileSystem.FileSystem, fileSystem));
        expect(acquired.map((name) => fs.existsSync(name))).toEqual([false, false]);
        expect(fs.readFileSync(selected, "utf8")).toBe(original + "Changed after acquisition.\n");
      }),
    ).pipe(Effect.provide(NodeServices.layer)),
);
