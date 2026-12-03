/**
 * Unit tests for Settings schema validation.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Schema from "effect/Schema";
import { describe, expect, it } from "vitest";
import {
  KnowledgeEntrySchema,
  SettingsSchema,
  SkillEntrySchema,
  SkillsMapSchema,
} from "./schema.js";

describe("Settings schema", () => {
  describe("valid settings", () => {
    it("defaults distribution intent to true and preserves an explicit opt-out", () => {
      const decode = Schema.decodeUnknownSync(SkillEntrySchema);
      const encode = Schema.encodeSync(SkillEntrySchema);

      expect(encode(decode({ source: "workspace", distribute: false }))).toEqual({
        source: "workspace",
        distribute: false,
      });
    });

    it.each([
      ["bare wildcard", ["*"]],
      ["substring glob", ["@acme/skills/code-*"]],
    ])("rejects %s minimumReleaseAgeExclude entries", (_name, entries) => {
      expect(() =>
        Schema.decodeUnknownSync(SettingsSchema)({ minimumReleaseAgeExclude: entries }),
      ).toThrow();
    });

    it("rejects configured sources that shadow a built-in source name", () => {
      expect(() =>
        Schema.decodeUnknownSync(SettingsSchema)({
          sources: [
            { name: "agentxm", type: "registry", location: "https://registry.example.test" },
          ],
        }),
      ).toThrow(/built-in or reserved source name/);
    });

    it("round-trips supported feature config blocks through schema encode", () => {
      const input = {
        skillsConfig: { dir: "extensions/skills" },
        rulesConfig: { dir: "extensions/rules" },
        knowledgeConfig: { dir: "extensions/knowledge", instructions: false },
        subagentsConfig: { dir: "extensions/subagents" },
        hooksConfig: { dir: "extensions/hooks" },
        mcpServersConfig: { dir: "extensions/mcps" },
        packsConfig: { dir: "extensions/packs" },
      };
      const decoded = Schema.decodeUnknownSync(SettingsSchema)(input);
      const encoded = Schema.encodeSync(SettingsSchema)(decoded);

      expect(encoded).toEqual(input);
    });

    it("round-trips an explicit Knowledge instruction-entry override", () => {
      const input = {
        source: "@acme/knowledge/payments@^1.0.0",
        instructionEntry: false,
      };
      const decoded = Schema.decodeUnknownSync(KnowledgeEntrySchema)(input);

      expect(decoded).toEqual({
        source: input.source,
        enabled: true,
        instructionEntry: false,
      });
      expect(Schema.encodeSync(KnowledgeEntrySchema)(decoded)).toEqual(input);
    });
  });

  describe("SkillsMap schema (skill name validation)", () => {
    it("rejects skill name with special characters", () => {
      const input = { "my@skill": "@wayne/skills/skill@^1.0.0" };

      expect(() => Schema.decodeUnknownSync(SkillsMapSchema)(input)).toThrow();
    });
  });
});
