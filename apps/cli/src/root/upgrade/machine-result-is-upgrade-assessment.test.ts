import * as Schema from "effect/Schema";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import {
  LOCAL_VERSION,
  TARGET_VERSION,
  runUpgradeCommand,
} from "../../test-support/upgrade-harness.js";
import { UpgradeAssessmentResultSchema } from "@agentxm/cli-maintenance/self-update/adapters/cli";
import { UpgradePayloadSchema } from "./handler.js";

const UpgradeWireSchema = Schema.Struct({
  ok: Schema.Boolean,
  mode: Schema.Literals(["preview", "apply"]),
  outcome: UpgradeAssessmentResultSchema.fields.outcome,
  result: UpgradePayloadSchema,
});

describe("Upgrade assessment contract", () => {
  it("requires every decision and evidence section in the versioned result", () => {
    const fields = UpgradeAssessmentResultSchema.fields;
    expect(Object.keys(fields).sort()).toEqual(
      [
        "canonical",
        "commands",
        "contract",
        "details",
        "disposition",
        "installerAvailability",
        "intent",
        "local",
        "message",
        "mutation",
        "outcome",
        "ownership",
        "platform",
        "recovery",
        "steps",
        "target",
        "verification",
      ].sort(),
    );
    expect(Schema.decodeUnknownSync(fields.contract)("upgrade-assessment-v1")).toBe(
      "upgrade-assessment-v1",
    );
  });
  it.effect("offers the exact previewed upgrade with reinstall preserved", () =>
    Effect.gen(function* () {
      const preview = yield* runUpgradeCommand({
        preview: true,
        requestedVersion: TARGET_VERSION,
        reinstall: true,
      });
      expect(preview.document).toMatchObject({
        suggestions: [{ cmd: `axm upgrade --reinstall ${TARGET_VERSION}` }],
      });
    }),
  );
  for (const scenario of [
    { name: "applied", options: {}, outcome: "applied", disposition: "upgraded" },
    { name: "preview", options: { preview: true }, outcome: "previewed", disposition: "previewed" },
    {
      name: "current",
      options: { localVersion: TARGET_VERSION },
      outcome: "no-op",
      disposition: "already-current",
    },
    {
      name: "installer lag",
      options: { formulaVersion: LOCAL_VERSION },
      outcome: "failed",
      disposition: "installer-lagging",
    },
  ])
    it.effect(`emits one complete assessment for ${scenario.name}`, () =>
      Effect.gen(function* () {
        const result = yield* runUpgradeCommand(scenario.options);
        expect(result.stdout.trim()).not.toBe("");
        // Parsing the complete stdout rejects multiple documents or non-JSON output;
        // parsing one renderer write would miss additional documents and split writes.
        const emitted: unknown = JSON.parse(result.stdout);
        const document = yield* Schema.decodeUnknownEffect(UpgradeWireSchema)(emitted);
        expect(document).toMatchObject({
          mode: scenario.options.preview === true ? "preview" : "apply",
          outcome: scenario.outcome,
          ok: result.exitCode === 0,
        });
        expect(document.result).not.toHaveProperty("outcome");
        expect(document.result).toMatchObject({
          contract: "upgrade-assessment-v1",
          disposition: scenario.disposition,
        });
        expect(emitted).toEqual(result.document);
      }),
    );
});
