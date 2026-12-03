/**
 * Built-CLI evidence for `cli/diagnostic-controls-select-the-requested-detail`.
 *
 * The specification lives beside the resolver it governs, in
 * `apps/cli/src/cli-flags/diagnostic-controls-select-the-requested-detail.spec.ts`,
 * and binds the precedence table to that resolver in process. These rows sample
 * that table against a real process: the built CLI parses the actual
 * global flags, reads the controlled process environment, produces a settings
 * parse failure, and renders its available cause and stack through the
 * production error screen. One row per detail level runs here; the full
 * precedence table stays in the specification.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import { defineExecutionBinding } from "@agentxm/specification-metadata";

import { makeOutputControlsFixture } from "./test-support/output-controls-harness.js";

export const executionBinding = defineExecutionBinding({
  requirements: [
    "cli/diagnostic-controls-select-the-requested-detail",
    "cli/machine-errors-use-the-stable-envelope",
  ],
  boundary: "process",
  rationale:
    "Only a real process shows the selected detail reaching rendered stderr: the built CLI parses the global flags itself, reads the environment it was given, and renders cause and stack through the production error screen.",
});

interface DetailCase {
  readonly label: string;
  readonly flags: ReadonlyArray<string>;
  readonly env: NodeJS.ProcessEnv;
  readonly detail: "ordinary" | "quiet" | "verbose" | "debug";
}

const cases = [
  { label: "ordinary default", flags: [], env: {}, detail: "ordinary" },
  { label: "verbose short flag", flags: ["-v"], env: {}, detail: "verbose" },
  { label: "debug numeric environment", flags: [], env: { AXM_DEBUG: "1" }, detail: "debug" },
  {
    label: "quiet after every diagnostic request",
    flags: ["--debug", "--verbose", "-q"],
    env: { AXM_VERBOSE: "1", AXM_DEBUG: "true" },
    detail: "quiet",
  },
] satisfies ReadonlyArray<DetailCase>;

describe("Diagnostic request precedence", () => {
  it.each(cases)(
    "$label selects the corresponding error detail",
    async ({ flags, env, detail }) => {
      const fixture = makeOutputControlsFixture();
      const settingsPath = path.join(fixture.project, "axm.json");
      try {
        fs.writeFileSync(settingsPath, "{\n");
        const result = await fixture.run(["list", "--scope", "project", ...flags], env);
        expect(result.exitCode, result.stdout + result.stderr).not.toBe(0);
        expect(result.stdout).toBe("");
        expect(result.stderr).toContain(settingsPath);
        expect(result.stderr).toContain("validation");
        expect(result.stderr).toContain("JSON");
        // These markers distinguish available diagnostic detail, not a fixed
        // cause sentence or a required stack location.
        expect(result.stderr.includes("Cause:")).toBe(detail === "verbose" || detail === "debug");
        expect(result.stderr.includes("Stack:")).toBe(detail === "debug");
        if (detail === "verbose" || detail === "debug") {
          expect(result.stderr).toContain("SettingsParseError");
        }
        expect(fs.readFileSync(settingsPath, "utf8")).toBe("{\n");
      } finally {
        fixture.cleanup();
      }
    },
  );
});

const MachineFailure = Schema.Struct({
  ok: Schema.Literal(false),
  code: Schema.Literal("validation"),
  cause: Schema.optional(
    Schema.Array(
      Schema.Struct({
        _tag: Schema.String,
        message: Schema.String,
        stack: Schema.optional(Schema.String),
      }),
    ),
  ),
});
const decodeMachineFailure = Schema.decodeUnknownSync(Schema.fromJsonString(MachineFailure));

describe("Machine failure diagnostic detail", () => {
  it.each([
    { flags: [], env: {}, cause: false, stack: false },
    { flags: ["--debug"], env: {}, cause: true, stack: true },
  ])("limits cause output for flags $flags and environment $env", async (row) => {
    const fixture = makeOutputControlsFixture();
    try {
      fs.writeFileSync(path.join(fixture.project, "axm.json"), "{\n");
      const result = await fixture.run(
        ["list", "--scope", "project", "--json", ...row.flags],
        row.env,
      );
      expect(result.exitCode, result.stdout + result.stderr).toBe(9);
      const document = decodeMachineFailure(result.stdout);
      expect(document.cause !== undefined).toBe(row.cause);
      if (row.cause) {
        expect(document.cause).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ _tag: "SettingsParseError", message: expect.any(String) }),
          ]),
        );
      }
      expect(document.cause?.some((cause) => cause.stack !== undefined) ?? false).toBe(row.stack);
      expect(result.stderr).toContain('"code":"validation"');
      expect(JSON.parse(result.stdout)).not.toHaveProperty("diagnostic");
    } finally {
      fixture.cleanup();
    }
  });
});
