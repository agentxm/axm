/**
 * Scenario: one skill materialized in several agent dirs yields one observed
 * entry, with a distinct occurrence identity, per catalog agent that reads
 * those dirs. The agent-dir scanner reads each physical directory once and
 * fans its occurrences out to every agent that reads it.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";
import type { ConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import {
  runScenario,
  SCENARIO_USER_HOME,
  SCENARIO_WORKSPACE_ROOT,
} from "../../__fixtures__/scenario-harness.js";
import type { ObservedSkill } from "../../extensions/skill.js";

const identityKey = (s: ObservedSkill): string => {
  const originKey =
    s.origin._tag === "agent-skill-dir" ? `agent-skill-dir:${s.origin.agentId}` : s.origin._tag;
  return `${s.key.scope}\u0000${s.key.type}\u0000${originKey}\u0000${s.contentRoot}`;
};

const expectedSkillAgentIdsFor = (
  agentIds: ReadonlyArray<ConfigurableAgentId>,
): ReadonlyArray<string> => {
  const observedDirs = agentIds.flatMap((agentId) => {
    const skills = AGENT_DESCRIPTORS[agentId].skills;
    return skills === undefined
      ? []
      : skills.locations
          .filter(
            (location) =>
              location.scope === "project" &&
              location.role === "primary" &&
              location.applicability.kind === "always",
          )
          .map((location) => location.path);
  });
  return observedDirs
    .flatMap((observedDir) =>
      Object.values(AGENT_DESCRIPTORS).flatMap((agent) => {
        const skills = agent.skills;
        return skills !== undefined &&
          skills.locations
            .filter(
              (location) =>
                location.scope === "project" && location.applicability.kind === "always",
            )
            .map(({ path }) => path)
            .includes(observedDir)
          ? [agent.id]
          : [];
      }),
    )
    .sort();
};

describe("observed-occurrence shape", () => {
  it.effect("same skill in two agent dirs produces two distinct observed entries", () =>
    Effect.gen(function* () {
      const observations = yield* runScenario(
        {
          workspaceRoot: SCENARIO_WORKSPACE_ROOT,
          userHome: SCENARIO_USER_HOME,
          project: {
            agentDirs: {
              "claude-code": {
                "skills/some-skill/SKILL.md": "# claude\n",
              },
              codex: {
                "skills/some-skill/SKILL.md": "# codex\n",
              },
            },
          },
        },
        (ctx) => ctx.scope("project").skills.observed,
      );
      const matches = observations.filter((a) => a.key.name === "some-skill");
      const expectedAgentIds = expectedSkillAgentIdsFor(["claude-code", "codex"]);
      expect(matches).toHaveLength(expectedAgentIds.length);
      const agentIds = matches
        .flatMap((a) => (a.origin._tag === "agent-skill-dir" ? [a.origin.agentId] : []))
        .map((id) => String(id))
        .sort();
      expect(agentIds).toEqual(expectedAgentIds);
      expect(new Set(matches.map(identityKey)).size).toBe(expectedAgentIds.length);
    }),
  );
});
