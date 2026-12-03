import * as Predicate from "effect/Predicate";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { allLintCatalogRuleIds } from "@agentxm/extension-content/lint";

const generatedSettingsSchemaPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../../../../../apps/cli/site-content/__generated__/schemas/settings.schema.json",
);

const readGeneratedSettingsSchema = (): Record<string, unknown> => {
  const parsed: unknown = JSON.parse(readFileSync(generatedSettingsSchemaPath, "utf8"));
  if (!Predicate.isObject(parsed)) {
    throw new Error("Expected generated settings schema to contain a JSON object.");
  }
  return parsed;
};

const getRecord = (record: Record<string, unknown>, key: string): Record<string, unknown> => {
  const value = record[key];
  if (!Predicate.isObject(value)) {
    throw new Error(`Expected ${key} to contain a JSON object.`);
  }
  return value;
};

const getDefinition = (schema: Record<string, unknown>, name: string): Record<string, unknown> =>
  getRecord(getRecord(schema, "definitions"), name);

const getProperty = (definition: Record<string, unknown>, name: string): Record<string, unknown> =>
  getRecord(getRecord(definition, "properties"), name);

describe("generated schemas", () => {
  it("publishes one severity property per catalog lint rule and admits no other keys", () => {
    const rules = getProperty(getDefinition(readGeneratedSettingsSchema(), "LintConfig"), "rules");
    const properties = getRecord(rules, "properties");

    expect(Object.keys(properties)).toEqual([...allLintCatalogRuleIds]);
    expect(rules["additionalProperties"]).toBe(false);
    for (const ruleId of allLintCatalogRuleIds) {
      expect(properties[ruleId]).toEqual({ $ref: "#/definitions/LintRuleSeverity" });
    }
  });
});
