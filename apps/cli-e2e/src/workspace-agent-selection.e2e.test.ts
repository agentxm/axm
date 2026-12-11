import * as fs from "node:fs";
import * as path from "node:path";
import { expect, it } from "vitest";
import { defineExecutionBinding } from "@agentxm/specification-metadata";
import { makeDirectoryFixture } from "./test-support/directory-harness.js";
import { writeWorkspaceState } from "./test-support/protected-state.js";

export const executionBinding = defineExecutionBinding({
  requirements: [
    "cli/agents/list/reports-configured-detected-and-available-agents",
    "cli/agents/add/records-membership-and-realizes-outputs",
    "cli/agents/remove/removes-membership-and-owned-outputs",
  ],
  boundary: "process",
  rationale:
    "Native agent detection, filtered answers and membership configuration are observed in the disposable selected workspace.",
});

it("filters agent detection independently and applies discovered membership through the public command", async () => {
  const f = makeDirectoryFixture();
  const options = ["--scope", "project", "--json", "--non-interactive", "--quiet"];
  try {
    writeWorkspaceState(f.invoking, { owner: "@acme", agents: ["claude-code"] });
    fs.mkdirSync(path.join(f.invoking, ".cursor"));
    const list = async (...flags: string[]) => {
      const r = await f.run(["agents", "list", ...flags, ...options]);
      expect(r.exitCode, r.stdout + r.stderr).toBe(0);
      return JSON.parse(r.stdout).result.items.map((item: { id: string }) => item.id);
    };
    const detected = await list("--detected"),
      available = await list("--available"),
      both = await list("--available", "--detected");
    expect(detected).toContain("cursor");
    expect(available).toContain("chatgpt");
    expect(detected).not.toContain("chatgpt");
    expect(both).toEqual(detected);
    const add = await f.run(["agents", "add", "--detected", ...options]);
    expect(add.exitCode, add.stdout + add.stderr).toBe(0);
    const state = () =>
      JSON.parse(fs.readFileSync(path.join(f.invoking, "axm.json"), "utf8")).agents;
    expect(state()).toContain("cursor");
    const noChange = await f.run(["agents", "add", "--detected", ...options]);
    expect(noChange.exitCode, noChange.stdout).toBe(0);
    expect(JSON.parse(noChange.stdout)).toMatchObject({ outcome: "no-op" });
    const previews = [];
    for (const override of [[], ["--accept-warnings"]]) {
      const result = await f.run([
        "agents",
        "remove",
        "cursor",
        "--preview",
        ...override,
        ...options,
      ]);
      expect(result.exitCode, result.stdout + result.stderr).toBe(0);
      const plan = JSON.parse(result.stdout).result;
      expect(plan.riskConditions ?? []).not.toContainEqual(
        expect.objectContaining({ policy: "accept-warnings" }),
      );
      expect(plan.counts.warnings).toBe(0);
      expect(plan.units).toContainEqual(
        expect.objectContaining({ label: "Remove cursor", state: "ready" }),
      );
      previews.push(plan.candidateId);
    }
    expect(previews[1]).toBe(previews[0]);
    const remove = await f.run(["agents", "remove", "cursor", "--accept-warnings", ...options]);
    expect(remove.exitCode, remove.stdout + remove.stderr).toBe(0);
    expect(state()).not.toContain("cursor");
    expect(state()).toContain("claude-code");
    const retired = ["agents", "add", "codemaker"];
    const blocked = await f.run([...retired, ...options]);
    expect(blocked.exitCode).not.toBe(0);
    expect(blocked.stdout).toContain("--accept-warnings");
    expect(state()).not.toContain("codemaker");
    const accepted = await f.run([...retired, "--accept-warnings", ...options]);
    expect(accepted.exitCode, accepted.stdout + accepted.stderr).toBe(0);
    expect(state()).toContain("codemaker");
  } finally {
    f.cleanup();
  }
}, 90_000);
