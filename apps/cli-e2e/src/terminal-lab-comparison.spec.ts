import * as fs from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { createTempDir, isolatedCliEnvironment } from "@agentxm/client-e2e-utils";
import { defineSpecification } from "@agentxm/specification-metadata";
import { Keys } from "@agentxm/test-support/key-steps";
import { ptyIsSupported, runUnderPtyEffect } from "@agentxm/test-support/pty";
import { runInTestScope } from "./test-support/fixture-process.js";

export const specification = defineSpecification({
  requirement: "tooling/terminal-lab-blind-transfers",
  title: "Reviewers can judge two real transfers before learning their order",
  statement:
    "The lab shall run one steady and one paused transfer of the same archive in random order in fresh projects, revealing the order only after both commands succeed, the server confirms both schedules and the reviewer answers.",
  class: "functional",
  role: "supporting",
  goals: ["dependable-change-process"],
  boundary: "process",
  boundaryRationale:
    "A PTY captures everything the reviewer can see before answering, including live CLI output, and the server supplies evidence independent of the CLI. One trial cannot establish the distribution of orders or whether a reviewer can distinguish them.",
  methods: ["example"],
  derivedFrom: ["tooling/terminal-lab-live-scenarios"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

it.skipIf(!ptyIsSupported)(
  "withholds the order until the reviewer answers and verifies both transfers even for an undecided reviewer",
  async ({ signal }) => {
    const entry = fileURLToPath(new URL("../../cli/scripts/lab/main.ts", import.meta.url));
    const root = createTempDir("axm-compare-");
    try {
      const result = await runInTestScope(
        runUnderPtyEffect(
          { runtime: "binary", path: "bun" },
          ["--conditions=axm-source", entry, "compare"],
          {
            cwd: root.path,
            env: isolatedCliEnvironment({
              HOME: root.path,
              AXM_USER_HOME: root.path,
              TMPDIR: root.path,
              TERM: "xterm-256color",
            }),
            actions: [{ awaiting: "Which transfer slowed down?" }, { send: Keys.enter.sequence }],
            awaitTimeout: 60_000,
          },
        ),
        signal,
      );
      expect(result.exitCode).toBe(0);
      expect(result.actions.every((a) => a.matched)).toBe(true);
      const blind = result.actions[0]?.emitted ?? "";
      expect(blind.match(/\$ axm install @test\/skills\/review/gu)).toHaveLength(2);
      const commands = blind.split("$ axm install @test/skills/review").slice(1);
      for (const transcript of commands) {
        const resultAt = transcript.indexOf("Installed 1 skill");
        expect(resultAt).toBeGreaterThan(0);
        expect(transcript.slice(0, resultAt)).toContain("Fetching");
        expect(transcript.slice(resultAt)).not.toMatch(/Fetching|Still at|Moving again/u);
      }
      expect(blind).not.toMatch(
        /install-st(?:eady|all)|server writes|Fixture|\d+ms +sent|Run [AB] [·|] (?:steady|stalled)/u,
      );
      expect(result.transcript.match(/Run [AB] [·|] steady/gu)).toHaveLength(1);
      expect(result.transcript.match(/Run [AB] [·|] stalled/gu)).toHaveLength(1);
      expect(result.transcript).toContain("Both schedules verified against the same archive.");
      expect(result.rawModeRestored).toBe(true);
      expect(result.cursorRestored).toBe(true);
      expect(fs.readdirSync(root.path).filter((name) => name.startsWith("axm-lab-"))).toEqual([]);
    } finally {
      root.cleanup();
    }
  },
);
