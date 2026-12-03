import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { snapshotTree } from "@agentxm/test-support";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli } from "./utils.js";

export const executionBinding = {
  requirements: [
    "cli/root-activation-accepts-unversioned-fqns",
    "cli/enable/preview-is-pure",
    "cli/disable/preview-is-pure",
  ],
  boundary: "process",
  rationale:
    "Runs the built CLI to exercise root FQN disable and enable of an authored skill, inspect settings after apply, and prove preview writes nothing.",
} as const;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

describe("Root enable and disable", () => {
  it("activates a skill by FQN through the real runtime", async () => {
    const workspace = createTempDir();
    const settingsPath = path.join(workspace.path, "axm.json");
    const run = async (args: ReadonlyArray<string>) => {
      const result = await runCli([...args, "--json", "--non-interactive"], {
        cwd: workspace.path,
      });
      expect(result.exitCode, `${args.join(" ")}\n${result.stdout}\n${result.stderr}`).toBe(0);
      return result;
    };
    try {
      await run(["setup", "--yes", "--scope", "project", "--agent", "claude-code"]);
      const settings: unknown = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
      if (typeof settings !== "object" || settings === null || Array.isArray(settings))
        throw new Error("Expected workspace settings");
      fs.writeFileSync(settingsPath, JSON.stringify({ ...settings, owner: "@acme" }));
      await run([
        "skills",
        "new",
        "example",
        "--owner",
        "@acme",
        "--description",
        "Root activation fixture",
      ]);
      const fqn = "@acme/skills/example";
      for (const verb of ["disable", "enable"] as const) {
        const before = snapshotTree(workspace.path);
        await run([verb, "--preview", fqn]);
        expect(snapshotTree(workspace.path)).toEqual(before);
        await run([verb, fqn]);
        const updated: unknown = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
        if (!isRecord(updated)) throw new Error("Expected updated workspace settings");
        const entries = updated["skills"];
        if (!isRecord(entries)) throw new Error("Expected configured type entries");
        const entry = entries["example"];
        if (typeof entry === "string") {
          expect(verb).toBe("enable");
          expect(entry).toBe("workspace");
        } else {
          if (!isRecord(entry)) throw new Error("Expected configured extension");
          expect(entry["enabled"] ?? true).toBe(verb === "enable");
        }
      }
    } finally {
      workspace.cleanup();
    }
  });
});
