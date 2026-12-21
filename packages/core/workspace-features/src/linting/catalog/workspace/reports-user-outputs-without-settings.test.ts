import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import {
  storedLockfileFixture,
  makeRegistrySkillLockEntry,
} from "@agentxm/workspace-kernel/workspace-state/testing";

import { lintProjectWithHome, lintServices } from "../../test-helpers.js";
import { isolatedLintRules, makeLintWorkspace } from "../../testing.js";
import { emitLockfileToml } from "@agentxm/workspace-kernel/workspace-state";

const RULE_ID = "workspace/user-outputs-have-settings";
const CANONICAL = ".axm/workspace/agent_extensions/registry.agentxm.ai/@acme/skills/review/src";
const skill = (name: string) => `---\nname: ${name}\ndescription: Fixture\n---\n# Skill\n`;

const TREE_INTEGRITY = `sha256-tree-v2:${"0".repeat(64)}`;
const subagentEntry = (name: string) => ({
  source: { type: "path", path: `/sources/subagents/${name}` },
  identity: { owner: "@acme", name },
  resolved: { tree: TREE_INTEGRITY },
  treeIntegrity: TREE_INTEGRITY,
});
const subagent = (name: string) => `---\nname: ${name}\ndescription: Fixture\n---\nReview.\n`;

describe("User outputs without settings", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("reports owned user outputs until the user workspace has readable settings", () => {
    const project = makeLintWorkspace({
      settings: { lint: { rules: isolatedLintRules(RULE_ID, undefined) } },
    });
    const home = makeLintWorkspace({
      files: {
        [`${CANONICAL}/SKILL.md`]: skill("review"),
        ".axm/workspace/axm.lock": emitLockfileToml(
          storedLockfileFixture({
            lockfileVersion: 1,
            skills: {
              review: makeRegistrySkillLockEntry({
                owner: decodeHandleSync("@acme"),
                name: "review",
              }),
            },
          }),
        ),
        ".claude/skills/notes/SKILL.md": skill("notes"),
      },
    });
    home.link(".claude/skills/review", CANONICAL);
    cleanups.push(project.cleanup, home.cleanup);
    return Effect.gen(function* () {
      const before = [project.snapshot(), home.snapshot()];
      const { document } = yield* lintProjectWithHome(project, home.root);
      expect(
        document.findings.map(({ ruleId, severity, message, location }) => ({
          ruleId,
          severity,
          message,
          file: location?.file,
        })),
      ).toEqual([
        {
          ruleId: RULE_ID,
          severity: "warning",
          message:
            "User-level skill ~/.claude/skills/review links to the source recorded by AXM, but the user workspace has no readable settings at ~/.axm/workspace/axm.json.",
          file: "~/.claude/skills/review",
        },
      ]);
      expect([project.snapshot(), home.snapshot()]).toEqual(before);

      home.writeFile(".axm/workspace/axm.json", `${JSON.stringify({ agents: [] })}\n`);
      const settled = yield* lintProjectWithHome(project, home.root, { strict: true });
      expect(settled.document.findings).toEqual([]);
    }).pipe(Effect.provide(lintServices(project)));
  });
  it.effect(
    "owns an accepted user-scope Subagent at its native path and not a hand-written one",
    () => {
      const project = makeLintWorkspace({
        settings: { lint: { rules: isolatedLintRules(RULE_ID, undefined) } },
      });
      const home = makeLintWorkspace({
        files: {
          ".axm/workspace/axm.lock": emitLockfileToml(
            storedLockfileFixture({ subagents: { reviewer: subagentEntry("reviewer") } }),
          ),
          ".claude/agents/reviewer.md": subagent("reviewer"),
          ".claude/agents/notes.md": subagent("notes"),
        },
      });
      cleanups.push(project.cleanup, home.cleanup);
      return Effect.gen(function* () {
        const { document } = yield* lintProjectWithHome(project, home.root);
        expect(document.findings.map(({ message, location }) => [message, location?.file])).toEqual(
          [
            [
              "User-level subagent ~/.claude/agents/reviewer.md is configured at this path, but the user workspace has no readable settings at ~/.axm/workspace/axm.json.",
              "~/.claude/agents/reviewer.md",
            ],
          ],
        );
      }).pipe(Effect.provide(lintServices(project)));
    },
  );
});
