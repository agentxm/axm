import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, it } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Ref from "effect/Ref";
import { defineSpecification } from "@agentxm/specification-metadata";
import { applySync, makeSyncFixture } from "../testing/sync-fixture.js";

export const specification = defineSpecification({
  requirement: "workspace/sync/preserves-grok-build-targets",
  title: "Grok Build upgrades preserve workspace membership and native destinations",
  statement:
    "AXM shall reconcile existing cursor and grok-cli selections independently without migrating settings, lock records, package implementations or native destinations, share one project AGENTS.md and one shared skill link, and leave imports and unselected targets untouched. Selecting GROK_HOME shall preserve user skill links and subagent projections already managed under ~/.grok.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "safe-repetition", "agent-interoperability"],
  boundary: "platform",
  boundaryRationale:
    "The production reconciler reads prior settings, package sources, native files and accepted projection digests in isolated project and home directories.",
  methods: ["example"],
  derivedFrom: ["cli/sync/preserves-configuration-and-resolutions"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

// Accepted projection records from AXM 0.55.0 for the authored sources below.
// Generate neither the expectations nor the package selections with the candidate.
const targets = [
  {
    id: "cursor",
    root: ".cursor",
    unit: {
      gen: "sha256:bdb2783486c36bf65d8f9b10227a545f0a6426d2e82dc0bc61f87d6f0dd83802",
      output: "sha256:bfb92c67305a9ee67e5763dc8769c3863c61cf0e7f3f19552a9b51df9b219092",
    },
  },
  {
    id: "grok-cli",
    root: ".grok",
    unit: {
      gen: "sha256:a091ea20238ad80111824fa1ba5b27eee107435342a9b658bf47c6d8402975ca",
      output: "sha256:d9b3da0416d84f9d632b99a143cc1a0bd02cf5a030ed9b4f8bf7737ce166b9fa",
    },
  },
] as const;
const reviewer = (id: string) =>
  `---\nname: fixture-reviewer\ndescription: Review fixture for ${id}\n---\nVerify the ${id} selection.\n`;
const rule = "Check the fixture files before reporting.\n";
const instructions = `<!-- axm:rules -->\n# Fixture instructions\n\n${rule}<!-- /axm:rules -->\n`;
const sourceFiles = {
  "rules/fixture-instructions/rule.json": JSON.stringify({
    $schema: "https://axm.sh/schemas/rule.schema.json",
    owner: "@fixture",
    name: "fixture-instructions",
    version: "0.1.0",
    description: "Check outputs",
    type: "rule",
    title: "Fixture instructions",
  }),
  "rules/fixture-instructions/src/RULE.md": rule,
  "subagents/fixture-reviewer/subagent.json": JSON.stringify({
    owner: "@fixture",
    type: "subagent",
    name: "fixture-reviewer",
    version: "0.0.1",
    description: "Review fixture",
    core: { instructions: "src/fixture-reviewer.md" },
    implementations: {
      cursor: { kind: "native", source: "src/cursor.md" },
      "grok-cli": { kind: "native", source: "src/grok-cli.md" },
    },
  }),
  "subagents/fixture-reviewer/src/fixture-reviewer.md": "Portable fallback.\n",
  "subagents/fixture-reviewer/src/cursor.md": reviewer("cursor"),
  "subagents/fixture-reviewer/src/grok-cli.md": reviewer("grok-cli"),
};

describe("Grok Build workspace upgrades", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "projects both implementations and one instruction region on a clean project sync",
    () => {
      const workspace = makeSyncFixture({
        settings: {
          owner: "@fixture",
          agents: ["cursor", "grok-cli"],
          instructionFiles: { fileName: "AGENTS.md" },
          rules: { "fixture-instructions": "workspace" },
          subagents: { "fixture-reviewer": "workspace" },
          skills: { check: "workspace" },
        },
        files: {
          ...sourceFiles,
          "skills/check/skill.json": JSON.stringify({
            owner: "@fixture",
            type: "skill",
            name: "check",
            version: "0.1.0",
            description: "Check files",
          }),
          "skills/check/src/SKILL.md": "---\nname: check\ndescription: Check files\n---\nCheck.\n",
        },
      });
      cleanups.push(workspace.cleanup);
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applySync();
            expect(workspace.readFile("AGENTS.md")).toBe(instructions);
            for (const { id, root } of targets) {
              expect(workspace.readFile(`${root}/agents/fixture-reviewer.md`)).toBe(reviewer(id));
              expect(fs.realpathSync(path.join(workspace.root, root, "skills/check"))).toEqual(
                fs.realpathSync(path.join(workspace.root, ".agents/skills/check")),
              );
            }
            for (const root of [".claude", ".codex"]) expect(workspace.exists(root)).toBe(false);
            const projected = workspace.snapshot();
            expect((yield* applySync())._tag).toBe("AlreadyReconciled");
            expect(workspace.snapshot()).toEqual(projected);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("retains both user implementations when GROK_HOME changes after installation", () =>
    Effect.gen(function* () {
      const directory = yield* Ref.make("");
      const workspace = makeSyncFixture({
        scope: "user",
        settings: { agents: ["cursor", "grok-cli"] },
        files: sourceFiles,
        configureConfigProvider: (original) =>
          ConfigProvider.make((key) =>
            key[0] === "GROK_HOME"
              ? Ref.get(directory).pipe(Effect.map(ConfigProvider.makeValue))
              : original.load(key),
          ),
      });
      cleanups.push(workspace.cleanup);
      workspace.writeSettings({
        agents: ["cursor", "grok-cli"],
        subagents: { "fixture-reviewer": path.join(workspace.root, "subagents/fixture-reviewer") },
      });
      yield* workspace.provide(applySync());
      for (const { id, root } of targets) {
        const file = path.join(workspace.home, root, "agents/fixture-reviewer.md");
        expect(fs.readFileSync(file, "utf8")).toBe(reviewer(id));
      }
      const installed = workspace.homeSnapshot();
      yield* Ref.set(directory, path.join(workspace.home, "choice"));
      expect((yield* workspace.provide(applySync()))._tag).toBe("AlreadyReconciled");
      expect(workspace.homeSnapshot()).toEqual(installed);
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  for (const selected of [[targets[0]], [targets[1]], targets]) {
    const agents = selected.map(({ id }) => id);
    for (const placement of ["project", "user", "user with GROK_HOME"] as const) {
      const scope = placement === "project" ? "project" : "user";
      it.effect(`preserves ${agents.join(" and ")} at ${placement} scope`, () => {
        const workspace = makeSyncFixture({
          scope,
          configureConfigProvider: (original) =>
            ConfigProvider.make((key) =>
              placement === "user with GROK_HOME" && key[0] === "GROK_HOME"
                ? Effect.succeed(ConfigProvider.makeValue("choice"))
                : original.load(key),
            ),
          installedExecutables: ["grok", "cursor-agent"],
          settings: {
            owner: "@fixture",
            agents,
            skills: { axm: { source: "workspace", origin: "bundled" } },
            ...(scope === "project"
              ? {
                  instructionFiles: { fileName: "AGENTS.md" },
                  rules: { "fixture-instructions": "workspace" },
                  subagents: { "fixture-reviewer": "workspace" },
                }
              : {}),
          },
          ...(scope === "project"
            ? {
                files: {
                  ...sourceFiles,
                  "AGENTS.md": instructions,
                  ...Object.fromEntries(
                    selected.map(({ root, id }) => [
                      `${root}/agents/fixture-reviewer.md`,
                      reviewer(id),
                    ]),
                  ),
                },
                lockfile: {
                  projections: {
                    rules: {
                      contract: 1,
                      units: {
                        "AGENTS.md": {
                          gen: "sha256:3a3f81272e02f774607c439265e3e2899bae2da7a7e12e750c38989d847b9f75",
                          output:
                            "sha256:25bcd2b207afa020e69781b0074c2a9466683936f5e0b7f0c68a3769c0135948",
                        },
                      },
                    },
                    subagents: {
                      contract: 1,
                      units: Object.fromEntries(
                        selected.map(({ root, unit }) => [
                          `${root}/agents/fixture-reviewer.md`,
                          unit,
                        ]),
                      ),
                    },
                  },
                },
              }
            : {}),
        });
        cleanups.push(workspace.cleanup);
        const native = scope === "project" ? workspace.root : workspace.home;
        const source = path.join(
          workspace.workspaceRoot,
          "agent_extensions/registry.agentxm.ai/@agentxm/skills/axm/src",
        );
        fs.mkdirSync(source, { recursive: true });
        fs.writeFileSync(
          path.join(source, "../skill.json"),
          JSON.stringify({
            owner: "@agentxm",
            type: "skill",
            name: "axm",
            version: "0.55.0",
          }),
        );
        fs.writeFileSync(
          path.join(source, "SKILL.md"),
          "---\nname: axm\ndescription: Check files\n---\nCheck.\n",
        );
        for (const root of [".agents", ...selected.map(({ root }) => root)]) {
          if (scope === "user" && root === ".cursor") continue;
          const dir = path.join(native, root, "skills");
          fs.mkdirSync(dir, { recursive: true });
          fs.symlinkSync(path.relative(dir, source), path.join(dir, "axm"), "dir");
        }
        for (const root of [".cursor", ".grok", ".claude", ".codex"]) {
          fs.mkdirSync(path.join(native, root), { recursive: true });
          fs.writeFileSync(path.join(native, root, "personal.txt"), "Unrelated content\n");
        }
        const before = [workspace.snapshot(), workspace.homeSnapshot()];
        return workspace
          .provide(
            Effect.gen(function* () {
              yield* applySync();
              expect([workspace.snapshot(), workspace.homeSnapshot()]).toEqual(before);
              expect(workspace.readSettings()["agents"]).toEqual(agents);
              expect((yield* applySync())._tag).toBe("AlreadyReconciled");
              expect([workspace.snapshot(), workspace.homeSnapshot()]).toEqual(before);
            }),
          )
          .pipe(Effect.provide(NodeServices.layer));
      });
    }
  }
});
