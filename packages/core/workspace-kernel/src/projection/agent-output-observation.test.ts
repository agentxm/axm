import { describe, expect, it } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import type * as Scope from "effect/Scope";

import { captureCopiedDirectory, captureNativeLocationSet } from "../locations/index.js";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { resolveProjectWorkspaceLayout, SettingsSchema } from "../workspace-state/index.js";
import { codingAgentFromDescriptor } from "../agent-adapters/index.js";

import { observeAgentOutputs } from "./agent-output-observation.js";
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
    FileSystem.FileSystem | Path.Path | Scope.Scope | CodingAgentRepository
  >,
) =>
  effect.pipe(Effect.provide(Layer.mergeAll(repositoryLayer, NodeServices.layer)), Effect.scoped);

describe("authored skill exclusion", () => {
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
