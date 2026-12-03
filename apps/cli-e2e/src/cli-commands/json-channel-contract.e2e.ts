/**
 * E2E acceptance tests for the global JSON-mode channel contract.
 *
 * For a failing command and an unexpected runtime defect, with `--json`:
 * - stdout is exactly one valid JSON document
 * - every non-empty stderr line parses via JSON.parse
 *
 * These assertions verify stream separation and parseable diagnostics;
 * command-specific result shapes have their own examples.
 */

import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { runCommand } from "@agentxm/client-e2e-utils";
import { runCli } from "../utils.js";

interface JsonChannelChecks {
  readonly stdoutDocument: unknown;
  readonly stderrEvents: ReadonlyArray<unknown>;
}

const assertJsonChannelContract = (result: {
  stdout: string;
  stderr: string;
}): JsonChannelChecks => {
  // stdout must be exactly one JSON document — JSON.parse on the full buffer
  // succeeds only when there is no trailing data after the document.
  const stdoutDocument: unknown = JSON.parse(result.stdout);

  // every non-empty stderr line must JSON.parse
  const stderrLines = result.stderr.split("\n").filter((line) => line.trim().length > 0);
  const stderrEvents = stderrLines.map((line): unknown => JSON.parse(line));

  return { stdoutDocument, stderrEvents };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

describe("JSON-mode channel contract (--json)", () => {
  describe("error class", () => {
    it("axm help <unknown-topic> --json emits one stdout error envelope and parseable stderr", async () => {
      const result = await runCli(["help", "definitely-not-a-real-topic", "--json"]);

      expect(result.exitCode).not.toBe(0);
      const { stdoutDocument, stderrEvents } = assertJsonChannelContract(result);
      expect(isRecord(stdoutDocument)).toBe(true);
      if (isRecord(stdoutDocument)) {
        expect(stdoutDocument["ok"]).toBe(false);
        expect(stdoutDocument["code"]).toBe("not_found");
      }
      // stderr should carry at least the matching machine error event
      const hasErrorEvent = stderrEvents.some(
        (event) => isRecord(event) && event["type"] === "error" && event["code"] === "not_found",
      );
      expect(hasErrorEvent).toBe(true);
    });
  });

  describe("unexpected-defect class", () => {
    it("the built runtime emits one redacted internal error document", async () => {
      const fixture = fileURLToPath(
        new URL("../fixtures/machine-output-defect.mjs", import.meta.url),
      );
      const result = await runCommand(process.execPath, [fixture, "--json"], {});

      expect(result.exitCode).not.toBe(0);
      const { stdoutDocument, stderrEvents } = assertJsonChannelContract(result);
      expect(isRecord(stdoutDocument)).toBe(true);
      if (isRecord(stdoutDocument)) {
        expect(stdoutDocument["ok"]).toBe(false);
        expect(stdoutDocument["code"]).toBe("internal");
        expect(JSON.stringify(stdoutDocument)).not.toContain("e2e-secret-sentinel");
      }
      expect(JSON.stringify(stderrEvents)).not.toContain("e2e-secret-sentinel");
    });
  });
});
