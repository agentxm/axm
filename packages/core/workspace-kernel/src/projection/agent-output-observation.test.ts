import { describe, expect, it } from "@effect/vitest";
import { NativePlatformTest } from "../locations/testing.js";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import type * as Scope from "effect/Scope";

import {
  captureCopiedDirectory,
  captureNativeLocationSet,
  type NativeEntryRemoval,
} from "../locations/index.js";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import {
  resolveProjectWorkspaceLayout,
  SettingsSchema,
  workspaceQuery,
} from "../workspace-state/index.js";
import { WorkspaceStateTest } from "../workspace-state/testing.js";
import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";
import { codingAgentFromDescriptor } from "../agent-adapters/index.js";

import {
  observeAgentOutputs,
  observeNamedSubagentOutputs,
  observeSkillAgentOutputs,
} from "./agent-output-observation.js";
import { CodingAgentRepository } from "./agents/coding-agent-repository.js";
import { makeCodingAgentRepository } from "./testing.js";

// Ownership scenarios need an unconditional reader at the custom source path,
// independently of vendor-specific workspace selection or migration conditions.
const fixtureReader = codingAgentFromDescriptor({
  id: "openclaw",
  name: "Fixture Skill reader",
  detection: { project: { markers: [] }, user: { markers: [] } },
  skills: {
    scopes: ["project"],
    writerSupported: false,
    locations: [
      {
        scope: "project",
        root: "project",
        path: "skills",
        shape: "directory",
        role: "primary",
        status: "canonical",
        applicability: { kind: "always" },
        provenance: { kind: "capability-sources" },
      },
    ],
  },
});
const repository = makeCodingAgentRepository([]);
const repositoryLayer = Layer.succeed(CodingAgentRepository, {
  ...repository,
  all: Effect.map(repository.all, (agents) =>
    agents.map((agent) => (agent.id === fixtureReader.id ? fixtureReader : agent)),
  ),
});

const expectedNames = {
  skill: new Set<string>(),
  subagent: new Set<string>(),
  hook: new Set<string>(),
  "mcp-server": new Set<string>(),
};
const directory = "skills";
const fixture = () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-authored-observer-" });
    const settings = Schema.decodeUnknownSync(SettingsSchema)({
      owner: "@acme",
      agents: [],
      skillsConfig: { dir: directory },
      skills: { review: { source: "workspace", enabled: false } },
      packs: { broken: "workspace" },
    });
    const layout = yield* resolveProjectWorkspaceLayout(decodeAbsolutePathSync(root), settings);
    const write = (relative: string, content: string) =>
      Effect.gen(function* () {
        const file = path.join(root, relative);
        yield* fs.makeDirectory(path.dirname(file), { recursive: true });
        yield* fs.writeFileString(file, content);
      });
    const manifest = JSON.stringify({
      owner: "@acme",
      type: "skill",
      name: "review",
      version: "1.0.0",
    });
    yield* write(`${directory}/review/skill.json`, manifest);
    yield* write(
      `${directory}/review/src/SKILL.md`,
      "---\nname: review\ndescription: Review\n---\nReview\n",
    );
    const args = {
      workspaceRoot: root,
      nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
      scope: "project" as const,
      desiredAgentIds: new Set<string>(),
      expectedNames,
      expectedHooks: [],
      declaredMcpNames: new Set<string>(),
      expectedSkillSources: { other: [path.join(layout.authoredRoot("skill"), "other/src")] },
      expectedSubagentNames: new Set<string>(),
      authoredSkills: { layout, entries: settings.skills ?? {} },
    };
    return { fs, path, root, write, args };
  });
const provide = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    FileSystem.FileSystem | Path.Path | Scope.Scope | CodingAgentRepository | NativeEntryRemoval
  >,
) =>
  effect.pipe(Effect.provide(Layer.mergeAll(repositoryLayer, NativePlatformTest)), Effect.scoped);

describe("authored skill exclusion", () => {
  it.effect(
    "selected Subagent inventory skips a proven missing container and finds a later native entry",
    () =>
      provide(
        Effect.gen(function* () {
          const { fs, path, root, write } = yield* fixture();
          yield* fs.makeDirectory(path.join(root, ".agents"));
          const native = path.join(yield* fs.realPath(root), ".agents", "agents");
          const reads: string[] = [];
          const port = FileSystem.make({
            ...fs,
            readDirectory: (file, options) =>
              Effect.suspend(() => {
                if (file === native) reads.push(file);
                return fs.readDirectory(file, options);
              }),
          });
          const observe = observeNamedSubagentOutputs({
            workspaceRoot: root,
            scope: "project",
            names: new Set(["review"]),
          }).pipe(Effect.provideService(FileSystem.FileSystem, port));
          expect(yield* observe).toEqual([]);
          expect(reads).toEqual([]);
          yield* write(".agents/agents/review.md", "review");
          const found = yield* observe;
          expect(found.map((row) => row.path)).toContain(path.join(native, "review.md"));
          expect(reads).toContain(native);
        }),
      ),
  );
  it.effect(
    "overlapping inventory requests list the same Skill container once in a workspace query",
    () =>
      provide(
        Effect.gen(function* () {
          const { args, fs, path, root, write } = yield* fixture();
          yield* write(".adal/skills/unowned/SKILL.md", "unowned skill");
          const target = path.join(yield* fs.realPath(root), ".adal/skills");
          const calls: string[] = [];
          const counted = FileSystem.make({
            ...fs,
            readDirectory: (directory, options) =>
              Effect.suspend(() => {
                if (path.resolve(directory) === target) calls.push(directory);
                return fs.readDirectory(directory, options);
              }),
          });
          const state = WorkspaceStateTest({
            scope: "project",
            projectRoot: decodeAbsolutePathSync(root),
            allowUninitialized: true,
          }).pipe(Layer.provide(WorkspaceFileWriteLocksLive));
          yield* workspaceQuery(
            Effect.gen(function* () {
              const first = yield* observeAgentOutputs({ ...args, types: ["skill"] });
              expect(first.outputs.some((entry) => entry.entryName === "unowned")).toBe(true);
              expect(calls).toHaveLength(1);
              const overlapping = yield* Effect.all(
                [
                  observeAgentOutputs(args),
                  observeAgentOutputs({ ...args, types: ["skill", "subagent"] }),
                ],
                { concurrency: 2 },
              );
              for (const result of overlapping) {
                expect(result.outputs.filter((entry) => entry.extensionType === "skill")).toEqual(
                  first.outputs,
                );
              }
              expect(calls).toHaveLength(1);
            }),
          ).pipe(Effect.provide(state), Effect.provideService(FileSystem.FileSystem, counted));
        }),
      ),
  );
  it.effect("observes Skill ownership without opening native Hook configuration", () =>
    provide(
      Effect.gen(function* () {
        const { args, fs, path, root, write } = yield* fixture();
        const settings = path.join(root, ".claude/settings.json");
        const skill = path.join(root, ".claude/skills/review");
        const src = path.join(root, "skills/review/src");
        yield* write(".claude/settings.json", "{broken");
        yield* fs.makeDirectory(path.dirname(skill), { recursive: true });
        yield* fs.symlink(src, skill);
        const inputs = { ...args, expectedSkillSources: { review: [src] } };
        const lists: string[] = [];
        const reads: string[] = [];
        const observed = {
          ...fs,
          readDirectory: (
            target: string,
            options?: Parameters<FileSystem.FileSystem["readDirectory"]>[1],
          ) =>
            Effect.sync(() => {
              lists.push(target);
            }).pipe(Effect.andThen(fs.readDirectory(target, options))),
          readFileString: (file: string, encoding?: string) =>
            Effect.sync(() => {
              reads.push(file);
            }).pipe(Effect.andThen(fs.readFileString(file, encoding))),
          readFile: (file: string) =>
            Effect.sync(() => {
              reads.push(file);
            }).pipe(Effect.andThen(fs.readFile(file))),
        };
        const skillInputs = { ...inputs, expectedSkills: new Set(["review"]) };
        const initial = yield* observeSkillAgentOutputs(skillInputs).pipe(
          Effect.provideService(FileSystem.FileSystem, observed),
        );
        expect(initial.outputs.find((item) => item.path === skill)?.ownership).toBe("owned");
        expect(reads).not.toContain(settings);
        const dormant = path.join(root, ".adal/skills");
        expect(lists).not.toContain(dormant);
        // A readable but unsearchable root cannot establish absent descendant routes.
        const fallbackLookups: string[] = [];
        const deniedSearch = {
          ...observed,
          realPath: (target: string) =>
            Effect.suspend(() => {
              fallbackLookups.push(target);
              return fs.realPath(target);
            }),
          stat: (target: string) =>
            target === `${root}${path.sep}.`
              ? fs.stat(path.join(root, "unsearchable-root"))
              : fs.stat(target),
        };
        yield* observeSkillAgentOutputs(skillInputs).pipe(
          Effect.provideService(FileSystem.FileSystem, deniedSearch),
        );
        expect(fallbackLookups).toContain(dormant);
        expect(lists).not.toContain(dormant);
        lists.length = 0;
        yield* fs.makeDirectory(dormant, { recursive: true });
        const alias = path.join(dormant, "older-native-name");
        yield* fs.symlink(src, alias);
        const discovered = yield* observeSkillAgentOutputs(skillInputs).pipe(
          Effect.provideService(FileSystem.FileSystem, observed),
        );
        expect(discovered.outputs.find((output) => output.path === alias)).toMatchObject({
          ownership: "owned",
          desired: false,
        });
        expect(lists.filter((entry) => entry === dormant)).toHaveLength(1);
        reads.length = 0;
        const selected = yield* observeAgentOutputs({ ...inputs, types: ["skill"] }).pipe(
          Effect.provideService(FileSystem.FileSystem, observed),
        );
        expect(reads).not.toContain(settings);
        const complete = yield* observeAgentOutputs(inputs).pipe(
          Effect.provideService(FileSystem.FileSystem, observed),
        );
        expect(selected.outputs).toEqual(
          complete.outputs.filter((output) => output.extensionType === "skill"),
        );
        expect(selected.diagnostics).toEqual([]);
        expect(reads).toContain(settings);
        expect(complete.diagnostics.some((entry) => entry.address.path === settings)).toBe(true);
        yield* fs.remove(skill);
        yield* fs.makeDirectory(skill);
        reads.length = 0;
        const later = yield* observeSkillAgentOutputs(skillInputs).pipe(
          Effect.provideService(FileSystem.FileSystem, observed),
        );
        expect(later.outputs.find((item) => item.path === skill)?.ownership).toBe("unowned");
        expect(reads).not.toContain(settings);
      }),
    ),
  );
  it.effect("tracks copied outputs by package ownership across a skill rename", () =>
    provide(
      Effect.gen(function* () {
        const { args, fs, path, root, write } = yield* fixture();
        const source = path.join(root, "skills/review/src");
        const oldTarget = path.join(root, ".claude/skills/review");
        const newTarget = path.join(root, ".claude/skills/inspect");
        yield* fs.makeDirectory(path.dirname(oldTarget), { recursive: true });
        yield* fs.copy(source, oldTarget);
        yield* captureCopiedDirectory(oldTarget, source);
        yield* write("skills/review/src/SKILL.md", "---\nname: inspect\n---\nReview\n");
        yield* fs.copy(source, newTarget);
        yield* captureCopiedDirectory(newTarget, source);
        const inventory = yield* observeAgentOutputs({
          ...args,
          desiredAgentIds: new Set(["claude-code"]),
          expectedNames: { ...args.expectedNames, skill: new Set(["review"]) },
          expectedSkillSources: { review: [source] },
        });
        expect(inventory.ownedResidue.find((output) => output.path === oldTarget)).toMatchObject({
          extensionName: "review",
          entryName: "review",
          proof: "copied-directory-receipt",
          desired: false,
        });
        expect(inventory.outputs.find((output) => output.path === newTarget)).toMatchObject({
          extensionName: "review",
          entryName: "inspect",
          proof: "copied-directory-receipt",
          desired: true,
        });
      }),
    ),
  );
});

describe("incomplete Hook observations", () => {
  it.effect("retains healthy Hook observations when another configuration fails to decode", () =>
    provide(
      Effect.gen(function* () {
        const { args, path, root, write } = yield* fixture();
        const blocked = path.join(root, ".claude/settings.json");
        const healthy = path.join(root, ".gemini/settings.json");
        yield* write(
          ".gemini/settings.json",
          JSON.stringify({ hooks: { BeforeAgent: [{ command: "echo healthy" }] } }),
        );
        yield* write(".claude/settings.json", "{broken");
        const inventory = yield* observeAgentOutputs(args);
        expect(
          inventory.diagnostics.filter(
            (diagnostic) =>
              diagnostic.extensionType === "hook" && diagnostic.address.path === blocked,
          ),
        ).toHaveLength(1);
        expect(
          inventory.outputs.some(
            (output) => output.extensionType === "hook" && output.containerPath === healthy,
          ),
        ).toBe(true);
        expect(
          inventory.outputs.some(
            (output) => output.extensionType === "hook" && output.containerPath === blocked,
          ),
        ).toBe(false);
        expect(inventory.unownedFootprints.some((output) => output.containerPath === blocked)).toBe(
          false,
        );
      }),
    ),
  );
});

describe("skill locations retained for the caller's classification", () => {
  it.effect("answer exactly as a fresh capture would", () =>
    provide(
      Effect.gen(function* () {
        const { args, fs, path, root } = yield* fixture();
        const source = path.join(root, "skills/review/src");
        const linked = path.join(root, ".claude/skills/review");
        const dangling = path.join(root, ".claude/skills/leftover");
        yield* fs.makeDirectory(path.dirname(linked), { recursive: true });
        yield* fs.symlink(source, linked);
        yield* fs.symlink(path.join(root, "missing"), dangling);
        // The shared directory links to itself, so its referent fails.
        const shared = path.join(root, ".agents/skills");
        yield* fs.makeDirectory(path.dirname(shared), { recursive: true });
        yield* fs.symlink(shared, shared);
        const agents = yield* (yield* CodingAgentRepository).all;
        const readers = (yield* Effect.forEach(agents, (agent) =>
          agent.resolveNativeReadLocations({
            workspaceRoot: root,
            scope: "project",
            kind: "skill",
          }),
        )).flatMap((locations) => locations.map((location) => location.path));
        const inventory = yield* observeAgentOutputs({
          ...args,
          expectedSkillSources: { review: [source] },
          retainSkillLocations: true,
        });
        const locations = inventory.skillLocations;
        if (locations === undefined) return expect.unreachable("skill locations were requested");
        const entries = [linked, dangling];
        const referents = [shared, ...readers, source];
        const fresh = yield* captureNativeLocationSet({ entries, referents });
        for (const entry of entries)
          expect(yield* locations.entry(entry).pipe(Effect.result)).toEqual(
            yield* fresh.entry(entry).pipe(Effect.result),
          );
        for (const referent of referents)
          expect(yield* locations.referent(referent).pipe(Effect.result)).toEqual(
            yield* fresh.referent(referent).pipe(Effect.result),
          );
      }),
    ),
  );
});
