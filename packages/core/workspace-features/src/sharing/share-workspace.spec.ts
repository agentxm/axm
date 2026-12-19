import { vi } from "vitest";
import * as Schema from "effect/Schema";
import { workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
// Raw node filesystem and Git subprocesses construct the real read-only repository fixtures.
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";

import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { afterEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { WorkspaceFileWriteLocksLive } from "@agentxm/workspace-kernel/settlement/live";
import * as Option from "effect/Option";

import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { defineSpecification } from "@agentxm/specification-metadata";
import { WorkspaceStateTest } from "@agentxm/workspace-kernel/workspace-state/testing";
import { discoverExtensionPackages } from "@agentxm/workspace-kernel/sources";
import { packageMetadataEcosystems, ShareFailed, ShareWorkspace } from "./index.js";

export const specification = defineSpecification({
  requirement: "cli/share-prints-live-install-command",
  title: "Share prints live install and package recommendation output without writing",
  statement:
    "Share shall refuse a checkout without an origin remote and otherwise shall report origin availability and print one install command whose typed selectors identify the distributable extensions the checkout offers, and never a package it holds from another publisher, with existing skills named by their source-relative paths, without requiring AXM setup; when an ecosystem is selected, it shall emit that ecosystem's portable agent extension recommendations with their Git source pinned to the sole tag at HEAD, without writing workspace state.",
  class: "functional",
  role: "experience",
  goals: ["trustworthy-distribution", "workspace-intent-fidelity"],
  boundary: "process",
  boundaryRationale:
    "The examples read real workspace files, inspect a real Git remote, and use the production repository finder while comparing the checkout before and after the query.",
  methods: ["example", "snapshot"],
  derivedFrom: [
    "extension-discovery/all-manifest-kinds-from-git-and-path",
    "extension-discovery/workspace-sources-offer-their-authored-roots",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const git = (root: string, args: ReadonlyArray<string>): void => {
  execFileSync("git", args, { cwd: root, stdio: "ignore" });
};

const writeSkill = (root: string, directory: string, name: string): void => {
  fs.mkdirSync(path.join(root, directory), { recursive: true });
  fs.writeFileSync(
    path.join(root, directory, "skill.json"),
    `${JSON.stringify({ owner: "@acme", type: "skill", name, version: "1.0.0" })}\n`,
  );
};

const snapshot = (root: string): ReadonlyArray<readonly [string, string]> => {
  const visit = (directory: string): ReadonlyArray<readonly [string, string]> =>
    fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
      if (entry.name === ".git") return [];
      const absolute = path.join(directory, entry.name);
      return entry.isDirectory()
        ? visit(absolute)
        : [[path.relative(root, absolute), fs.readFileSync(absolute, "utf8")]];
    });
  return [...visit(root)].sort(([left], [right]) => left.localeCompare(right));
};

const makeWorkspace = (withOrigin: boolean) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "axm-share-")));
  fs.writeFileSync(
    path.join(root, "axm.json"),
    `${JSON.stringify({
      owner: "@acme",
      agents: [],
      skills: {
        shared: "workspace",
        private: { source: "workspace", distribute: false },
      },
    })}\n`,
  );
  fs.writeFileSync(path.join(root, "axm.lock"), "version = 1\n");
  writeSkill(root, "skills/shared", "shared");
  writeSkill(root, "skills/private", "private");
  writeSkill(root, "skills/undeclared", "undeclared");
  // A copy the workspace installed from another publisher is not its own to share.
  writeSkill(root, "agent_extensions/registry.example/@other/skills/held", "held");
  git(root, ["init", "--quiet", "--initial-branch=main"]);
  git(root, ["config", "user.email", "test@example.com"]);
  git(root, ["config", "user.name", "Test"]);
  git(root, ["add", "."]);
  git(root, ["commit", "--quiet", "-m", "fixture"]);
  git(root, ["tag", "v1.2.3"]);
  if (withOrigin) git(root, ["remote", "add", "origin", pathToFileURL(root).href]);
  return root;
};

describe("Share workspace", () => {
  const roots: Array<string> = [];
  afterEach(() => {
    for (const root of roots.splice(0)) fs.rmSync(root, { recursive: true, force: true });
  });

  it.effect("prints exactly the finder set with live availability and writes nothing", () =>
    Effect.gen(function* () {
      const root = makeWorkspace(true);
      roots.push(root);
      const before = snapshot(root);
      const layer = Layer.provideMerge(
        WorkspaceStateTest({ scope: "project", projectRoot: decodeAbsolutePathSync(root) }),
        Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest),
      );
      const result = yield* ShareWorkspace.query().pipe(Effect.provide(layer));
      const discovered = yield* discoverExtensionPackages(root, {
        names: [],
        owner: Option.none(),
        type: "*",
      }).pipe(Effect.provide(NativePlatformTest));

      expect(discovered.map((candidate) => candidate.standing)).toContain("held");
      expect(result.extensions).toEqual(
        discovered
          .filter((candidate) => candidate.standing === "offered")
          .map((candidate) => ({
            type: candidate.kind === "manifest" ? candidate.identity.type : "skill",
            name: candidate.kind === "manifest" ? candidate.identity.name : candidate.name,
            selector:
              candidate.kind === "manifest"
                ? candidate.identity.name
                : candidate.sourcePath === "."
                  ? candidate.name
                  : candidate.sourcePath,
          })),
      );
      expect(result.installCommand).not.toContain("held");
      expect(result).toMatchObject({
        command: "share",
        availability: "available",
        extensions: [
          { type: "skill", name: "shared" },
          { type: "skill", name: "undeclared" },
        ],
      });
      expect(result.installCommand.replaceAll(root, "<workspace>")).toMatchInlineSnapshot(
        `"axm install --skill shared --skill undeclared file://<workspace>"`,
      );
      expect(result.installCommand).not.toContain("--skill private");
      expect(snapshot(root)).toEqual(before);
    }),
  );

  it.effect("shares an uninitialized native skill collection with exact path selectors", () =>
    Effect.gen(function* () {
      const root = makeWorkspace(true);
      roots.push(root);
      fs.rmSync(path.join(root, "axm.json"));
      fs.rmSync(path.join(root, "axm.lock"));
      fs.rmSync(path.join(root, "skills"), { recursive: true });
      fs.rmSync(path.join(root, "agent_extensions"), { recursive: true });
      for (const directory of [".agents/skills/review", "nested/skills/review"]) {
        fs.mkdirSync(path.join(root, directory), { recursive: true });
        fs.writeFileSync(
          path.join(root, directory, "SKILL.md"),
          "---\nname: Same Display\ncustom: unchanged\n---\n# Review\n",
        );
      }
      const before = snapshot(root);
      const layer = Layer.provideMerge(
        WorkspaceStateTest({
          scope: "project",
          projectRoot: decodeAbsolutePathSync(root),
          allowUninitialized: true,
        }),
        Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest),
      );
      const result = yield* ShareWorkspace.query().pipe(Effect.provide(layer));
      expect(result.extensions.map((entry) => entry.selector).sort()).toEqual([
        ".agents/skills/review",
        "nested/skills/review",
      ]);
      expect(result.installCommand).toContain("--skill .agents/skills/review");
      expect(result.installCommand).toContain("--skill nested/skills/review");
      expect(snapshot(root)).toEqual(before);
    }),
  );

  it.effect("refuses a repository without origin and writes nothing", () =>
    Effect.gen(function* () {
      const root = makeWorkspace(false);
      roots.push(root);
      const before = snapshot(root);
      const layer = Layer.provideMerge(
        WorkspaceStateTest({ scope: "project", projectRoot: decodeAbsolutePathSync(root) }),
        Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest),
      );
      const result = yield* ShareWorkspace.query().pipe(Effect.provide(layer), Effect.result);

      expect(result._tag).toBe("Failure");
      if (result._tag === "Failure") {
        expect(result.failure).toBeInstanceOf(ShareFailed);
        expect(result.failure).toMatchObject({
          detail: "Cannot share this workspace because its Git repository has no origin remote.",
        });
      }
      expect(snapshot(root)).toEqual(before);
    }),
  );

  it.effect(
    "two metadata renderers share the selected repository facts and a new query sees its new tag",
    () =>
      Effect.gen(function* () {
        const root = makeWorkspace(true);
        roots.push(root);
        const layer = Layer.provideMerge(
          WorkspaceStateTest({ scope: "project", projectRoot: decodeAbsolutePathSync(root) }),
          Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest),
        );
        const manifest = fs.readFileSync(path.join(root, "skills", "shared", "skill.json"), "utf8");
        const parse = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(JSON, "parse")),
          (spy) => Effect.sync(() => spy.mockRestore()),
        );
        const parses = () => parse.mock.calls.filter(([source]) => source === manifest).length;
        const trace = path.join(root, ".git", "share-git-processes.jsonl");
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
        const counts = () => {
          const commands = fs
            .readFileSync(trace, "utf8")
            .trim()
            .split("\n")
            .map((line) => event(line))
            .filter((x) => x.event === "start");
          return {
            remote: commands.filter((x) => x.argv?.includes("remote")).length,
            availability: commands.filter((x) => x.argv?.includes("ls-remote")).length,
            tag: commands.filter((x) => x.argv?.includes("--points-at")).length,
          };
        };
        yield* workspaceQuery(
          Effect.gen(function* () {
            const npm = yield* ShareWorkspace.query({ ecosystem: "npm" });
            expect(counts()).toEqual({ remote: 1, availability: 1, tag: 1 });
            expect(parses()).toBe(1);
            const composer = yield* ShareWorkspace.query({ ecosystem: "composer" });
            expect(counts()).toEqual({ remote: 1, availability: 1, tag: 1 });
            expect(parses()).toBe(1);
            expect(npm.packageMetadata).toMatchObject({ location: "package.json", tag: "v1.2.3" });
            expect(composer.packageMetadata).toMatchObject({
              location: "composer.json extra.agentExtensions",
              tag: "v1.2.3",
            });
          }),
        ).pipe(Effect.provide(layer));
        git(root, ["tag", "-d", "v1.2.3"]);
        git(root, ["tag", "v2.0.0"]);
        const next = yield* ShareWorkspace.query({ ecosystem: "npm" }).pipe(Effect.provide(layer));
        expect(next.packageMetadata?.tag).toBe("v2.0.0");
        expect(counts()).toEqual({ remote: 2, availability: 2, tag: 2 });
        expect(parses()).toBe(2);
      }).pipe(Effect.scoped),
  );

  it.effect("emits tagged package-native metadata for every supported ecosystem", () =>
    Effect.gen(function* () {
      const root = makeWorkspace(true);
      roots.push(root);
      const before = snapshot(root);
      const layer = Layer.provideMerge(
        WorkspaceStateTest({ scope: "project", projectRoot: decodeAbsolutePathSync(root) }),
        Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest),
      );

      for (const ecosystem of packageMetadataEcosystems) {
        const result = yield* ShareWorkspace.query({ ecosystem }).pipe(Effect.provide(layer));

        expect(result.packageMetadata?.ecosystem).toBe(ecosystem);
        expect(result.packageMetadata?.tag).toBe("v1.2.3");
        expect(result.packageMetadata?.location.length).toBeGreaterThan(0);
        expect(result.packageMetadata?.content).toContain("@acme/skills/shared");
        expect(result.packageMetadata?.content).toContain("v1.2.3");
      }

      // npm carries the portable recommendations with their Git source pinned to the tag.
      const result = yield* ShareWorkspace.query({ ecosystem: "npm" }).pipe(Effect.provide(layer));
      expect(result.packageMetadata).toMatchObject({
        ecosystem: "npm",
        location: "package.json",
        tag: "v1.2.3",
      });
      expect(JSON.parse(result.packageMetadata?.content ?? "{}")).toEqual({
        agentExtensions: [
          {
            ref: "@acme/skills/shared",
            source: { type: "git", url: pathToFileURL(root).href, revision: "v1.2.3" },
          },
          {
            ref: "@acme/skills/undeclared",
            source: { type: "git", url: pathToFileURL(root).href, revision: "v1.2.3" },
          },
        ],
      });
      expect(snapshot(root)).toEqual(before);
    }),
  );
});
