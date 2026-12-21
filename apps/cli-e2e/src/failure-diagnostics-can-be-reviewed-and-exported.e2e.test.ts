import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";

import { makeOutputControlsFixture } from "./test-support/output-controls-harness.js";

const FailureOutput = Schema.Struct({
  ok: Schema.Literal(false),
  diagnosticId: Schema.String.check(
    Schema.isPattern(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u),
  ),
});
const ReviewOutput = Schema.Struct({
  ok: Schema.Literal(true),
  result: Schema.Struct({
    diagnosticId: Schema.String,
    sha256: Schema.String,
    record: Schema.Unknown,
  }),
});
const decodeFailure = Schema.decodeUnknownSync(Schema.fromJsonString(FailureOutput));
const decodeReview = Schema.decodeUnknownSync(Schema.fromJsonString(ReviewOutput));

describe("Local failure diagnostics", () => {
  it.each(["json", "text"])(
    "retains and exports a reviewed %s failure with remote telemetry disabled",
    async (format) => {
      const fixture = makeOutputControlsFixture();
      try {
        fs.writeFileSync(path.join(fixture.project, "axm.json"), "{\n");
        const env = { DISABLE_TELEMETRY: "1", DO_NOT_TRACK: "1", AXM_TELEMETRY: "0" };
        const failed = await fixture.run(
          ["list", "--scope", "project", ...(format === "json" ? ["--json"] : [])],
          env,
        );
        expect(failed.exitCode, failed.stdout + failed.stderr).not.toBe(0);
        if (format === "json") {
          const document: unknown = JSON.parse(failed.stdout);
          expect(document).not.toHaveProperty("diagnostic");
          expect(document).not.toHaveProperty("cause");
        }
        const id =
          format === "json"
            ? decodeFailure(failed.stdout).diagnosticId
            : /Diagnostic ID\s*:?\s*([0-9a-f-]{36})/u.exec(failed.stderr)?.[1];
        if (id === undefined)
          throw new Error("The failed invocation did not expose a Diagnostic ID.");
        const recordPath = path.join(fixture.home, ".axm", "diagnostics", `${id}.json`);
        expect(fs.statSync(recordPath).size).toBeLessThanOrEqual(64 * 1024);
        if (process.platform !== "win32") expect(fs.statSync(recordPath).mode & 0o777).toBe(0o600);
        // The separate support invocation does not need the malformed workspace.
        const reviewed = await fixture.run(["diagnostics", "show", id, "--json"], env);
        expect(reviewed.exitCode, reviewed.stdout + reviewed.stderr).toBe(0);
        const review = decodeReview(reviewed.stdout).result;
        expect(review.diagnosticId).toBe(id);
        expect(review.record).toMatchObject({
          eventId: id,
          causes: expect.arrayContaining([expect.objectContaining({ _tag: "SettingsParseError" })]),
        });
        expect(review.record).not.toHaveProperty("contract");
        // Export reads only the retained record, whatever format reported the
        // failure, so one row carries the export outcomes.
        if (format !== "json") return;
        const output = path.join(fixture.project, "reviewed-diagnostic.json");
        const unreviewed = await fixture.run(
          ["diagnostics", "export", id, "--review-sha256", "0".repeat(64), output, "--json"],
          env,
        );
        expect(unreviewed.exitCode).toBe(9);
        expect(JSON.parse(unreviewed.stdout)).toMatchObject({ ok: false, code: "validation" });
        expect(fs.existsSync(output)).toBe(false);
        const invalidDirectory = await fixture.run(
          [
            "diagnostics",
            "export",
            id,
            "--review-sha256",
            review.sha256,
            path.join(fixture.project, "missing", "record.json"),
            "--json",
          ],
          env,
        );
        expect(invalidDirectory.exitCode).toBe(9);
        expect(JSON.parse(invalidDirectory.stdout)).toMatchObject({
          ok: false,
          code: "validation",
        });
        const exported = await fixture.run(
          ["diagnostics", "export", id, "--review-sha256", review.sha256, output, "--json"],
          env,
        );
        expect(exported.exitCode, exported.stdout + exported.stderr).toBe(0);
        expect(fs.readFileSync(output, "utf8")).toBe(`${JSON.stringify(review.record, null, 2)}\n`);
        const retained = fs.readFileSync(output, "utf8");
        const overwrite = await fixture.run(
          ["diagnostics", "export", id, "--review-sha256", review.sha256, output, "--json"],
          env,
        );
        expect(overwrite.exitCode).toBe(6);
        expect(JSON.parse(overwrite.stdout)).toMatchObject({ ok: false, code: "conflict" });
        expect(fs.readFileSync(output, "utf8")).toBe(retained);
      } finally {
        fixture.cleanup();
      }
    },
  );
});
