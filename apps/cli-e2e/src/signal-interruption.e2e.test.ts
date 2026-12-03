import { describe, expect, it } from "vitest";

import { createTempDir } from "@agentxm/client-e2e-utils";
import { interruptOnFirstRegistryRequest } from "./e2e/interruption.js";

/**
 * Binds this file's evidence to the requirement identities it executes at the
 * process boundary. The literal shape is read by the specification catalog.
 */
export const executionBinding = {
  requirements: [
    "cli/interruption-preserves-authority-and-reports-recovery",
    "cli/machine-errors-use-declared-codes",
  ],
  boundary: "process",
  rationale:
    "Delivers a real signal to the built binary mid-read, so the stderr termination event with its declared code and the signal exit code are observed from outside the process rather than derived in memory.",
} as const;

describe("signal interruption", () => {
  it("interrupting a read command reports the termination on stderr and exits 130", async () => {
    const workspace = createTempDir();
    try {
      const result = await interruptOnFirstRegistryRequest(
        ["view", "@test/skills/interrupt", "--json"],
        { cwd: workspace.path, userHome: workspace.path },
      );

      expect(result.code, result.stdout + result.stderr).toBe(130);
      // A command with no operation boundary resolves nothing itself: no
      // stdout envelope, just the machine-readable termination notice.
      expect(result.stdout.trim()).toBe("");
      const diagnostics = result.stderr
        .trim()
        .split("\n")
        .filter((line) => line.length > 0)
        .map((line) => JSON.parse(line));
      expect(diagnostics).toContainEqual({
        type: "error",
        code: "interrupted",
        message: "Cancelled by SIGINT.",
        signal: "SIGINT",
      });
    } finally {
      workspace.cleanup();
    }
  });
});
