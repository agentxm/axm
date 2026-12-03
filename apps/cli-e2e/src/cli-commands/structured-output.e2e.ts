/**
 * E2E tests for structured output via global --json.
 *
 * Explicit --json makes command results machine-readable on stdout, while
 * renderer chrome stays on stderr as NDJSON.
 */

import { describe, expect, it } from "vitest";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli } from "../utils.js";

const parseJson = (output: string): Record<string, unknown> => JSON.parse(output);

describe("structured output (--json)", () => {
  it("logout --json emits a structured result document", async () => {
    const temp = createTempDir();
    try {
      const result = await runCli(["logout", "--json"], {
        cwd: temp.path,
        env: { AXM_TOKEN: "" },
      });

      expect(result.exitCode).toBe(0);
      expect(parseJson(result.stdout)).toMatchObject({
        ok: true,
        result: { status: "not-logged-in" },
      });
      // `axm logout` is a progress-liveness family, so the sign-out crosses as
      // lifecycle NDJSON on stderr while stdout carries exactly one document.
      const stderrLines = result.stderr.split("\n").filter((line) => line.trim().length > 0);
      expect(stderrLines.map((line): unknown => JSON.parse(line))).toEqual([
        { type: "progress", event: expect.objectContaining({ _tag: "OperationStarted" }) },
        { type: "progress", event: expect.objectContaining({ _tag: "OperationSettled" }) },
      ]);
    } finally {
      temp.cleanup();
    }
  });

  it("token --json is refused without a secret in any document", async () => {
    const temp = createTempDir();
    try {
      const result = await runCli(["token", "show", "--json"], {
        cwd: temp.path,
        env: { AXM_TOKEN: "test-json-token" },
      });

      expect(result.exitCode).toBe(2);
      expect(parseJson(result.stdout)).toMatchObject({ ok: false, code: "usage" });
      expect(result.stdout + result.stderr).not.toContain("test-json-token");
    } finally {
      temp.cleanup();
    }
  });
});
