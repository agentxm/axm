import { NativePlatformTest } from "../../../locations/testing.js";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { afterEach, beforeEach } from "vitest";
import { expectRecord } from "../../test-helpers.js";
import { ReleaseAgeExcludePatternSchema } from "@agentxm/extension-model/unstable/extensions/fqn-pattern";
import { renderExistingSettings, writeSettingsAtPath } from "./settings.js";
import { SettingsSchema, type Settings } from "./schema.js";

describe("settings", () => {
  let tempDir: string;
  let axmDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "settings-test-"));
    axmDir = path.join(tempDir, ".axm");
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  const withContext = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(Effect.provide(NativePlatformTest));

  describe("writeSettingsAtPath", () => {
    it.effect("falls back to canonical output when an edit produces invalid content", () =>
      Effect.gen(function* () {
        const canonicalContent = `{
  "agents": [
    "claude-code"
  ]
}\n`;
        const result = yield* renderExistingSettings(
          "{}\n",
          {},
          { agents: ["claude-code"] },
          () => canonicalContent,
          () => Effect.succeed({ _tag: "Success", text: "{ invalid" }),
        );

        expect(result).toEqual({
          content: canonicalContent,
          fallbackReason: "edited_content_invalid",
        });
      }),
    );

    it.effect("round-trips minimumReleaseAgeExclude patterns through a settings write", () =>
      withContext(
        Effect.gen(function* () {
          const decodePattern = Schema.decodeUnknownSync(ReleaseAgeExcludePatternSchema);
          const settings: Settings = {
            agents: ["claude-code"],
            minimumReleaseAgeExclude: [decodePattern("@acme/*")],
            minimumReleaseAge: "24h",
          };

          yield* writeSettingsAtPath(path.join(axmDir, "axm.json"), settings);

          const content = fs.readFileSync(path.join(axmDir, "axm.json"), "utf-8");
          const parsed = expectRecord(JSON.parse(content));
          expect(parsed["minimumReleaseAgeExclude"]).toEqual(["@acme/*"]);
          expect(Schema.decodeUnknownSync(SettingsSchema)(parsed)).toEqual(settings);
        }),
      ),
    );

    it.effect("round-trips the non-default Knowledge instruction setting", () =>
      withContext(
        Effect.gen(function* () {
          const settings: Settings = {
            agents: ["claude-code"],
            skills: { commit: { source: "^1.0.0", enabled: true } },
            knowledgeConfig: { instructions: false },
          };

          yield* writeSettingsAtPath(path.join(axmDir, "axm.json"), settings);

          const content = fs.readFileSync(path.join(axmDir, "axm.json"), "utf-8");
          const decoded = Schema.decodeUnknownSync(SettingsSchema)(JSON.parse(content));
          expect(decoded).toEqual(settings);
        }),
      ),
    );
  });
});
