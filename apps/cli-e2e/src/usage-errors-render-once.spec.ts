import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";
import { defineSpecification } from "@agentxm/specification-metadata";
import { makeOutputControlsFixture } from "./test-support/output-controls-harness.js";
import { recordWireWitness } from "./test-support/wire-contracts.js";

export const specification = defineSpecification({
  requirement: "cli/usage-errors-render-once",
  title: "Usage failures show a synopsis followed by one error block",
  statement:
    "A parser usage failure shall exit 2 with a command synopsis, full help invocation and one Usage error block in human output or one structured failure document with code usage in machine output.",
  class: "functional",
  role: "experience",
  goals: ["actionable-diagnostics", "machine-automation"],
  boundary: "process",
  boundaryRationale:
    "Duplicate rendering is observable across the built process stdout and stderr boundaries.",
  methods: ["example"],
  derivedFrom: ["cli/command-help-is-complete"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const Failure = Schema.Struct({
  ok: Schema.Literal(false),
  code: Schema.Literal("usage"),
});
const decodeFailure = Schema.decodeUnknownSync(Schema.fromJsonString(Failure));

describe("Usage error rendering", () => {
  // Every named command keeps its human row; machine usage failures share one
  // generic envelope, so one machine row represents them.
  for (const { command, format } of [
    { command: ["diagnostics", "show"], format: "text" },
    { command: ["diagnostics", "show"], format: "json" },
    { command: ["diagnostics", "export"], format: "text" },
    { command: ["token", "revoke"], format: "text" },
    { command: ["update", "--prevew"], format: "text" },
  ]) {
    it(`${command.join(" ")} renders one ${format} failure`, async () => {
      const fixture = makeOutputControlsFixture();
      try {
        const result = await fixture.run([...command, ...(format === "json" ? ["--json"] : [])]);
        expect(result.exitCode, result.stdout + result.stderr).toBe(2);
        if (format === "json") {
          expect(decodeFailure(result.stdout)).toMatchObject({ ok: false, code: "usage" });
          // These required positional arguments are absent: the parser cannot
          // invoke a target handler. The independent exit/error assertions
          // above establish this boundary, rather than inferring it from the
          // absence of progress on stderr.
          recordWireWitness(result, "generic-error:before-operation");
        } else {
          expect(result.stdout).toBe("");
          expect(result.stderr).toContain("USAGE");
          const path = command.filter((arg) => !arg.startsWith("--")).join(" ");
          expect(result.stderr).toContain(`axm ${path} --help`);
          expect(result.stderr).not.toContain("EXAMPLES");
          if (path === "update") expect(result.stderr).toContain("--preview");
          expect(result.stderr.indexOf("USAGE")).toBeLessThan(result.stderr.indexOf("Usage error"));
          expect((result.stdout + result.stderr).match(/Usage error/gu)).toHaveLength(1);
          expect(result.stderr).toContain("usage, exit 2");
        }
      } finally {
        fixture.cleanup();
      }
    });
  }
});
