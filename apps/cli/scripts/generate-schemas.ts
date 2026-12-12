/**
 * Generate JSON Schema files from Effect schemas.
 *
 * This script generates JSON Schema files for all manifest types,
 * settings, and lockfile schemas. The published public schema surface
 * lives under `apps/cli/site-content/schemas`, so generation
 * writes there directly instead of scattering files across package
 * internals and re-exporting them one by one.
 */

// Runs under `bun --conditions=axm-source`, so every workspace package import
// resolves to source and committed site-content cannot drift behind stale dist
// output.

import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import { runGeneration, writeGenerated } from "./generation.js";
import * as JsonSchema from "effect/JsonSchema";
import * as Schema from "effect/Schema";
import { SkillManifestSchema } from "@agentxm/extension-model/unstable/skills/manifest-schema";
import { McpServerManifestSchema } from "@agentxm/extension-model/unstable/mcps/manifest-schema";
import { SubagentManifestSchema } from "@agentxm/extension-model/unstable/subagents/manifest-schema";
import { PackManifestSchema } from "@agentxm/extension-model/unstable/packs/manifest-schema";
import { RuleManifestSchema } from "@agentxm/extension-model/unstable/rules/manifest-schema";
import { HookManifestSchema } from "@agentxm/extension-model/unstable/hooks/manifest-schema";
import { KnowledgeManifestSchema } from "@agentxm/extension-model/unstable/knowledge";
import { AgentExtensionsMetadataSchema } from "@agentxm/extension-model/unstable/recommendations/agent-extensions";
import { allLintCatalogRuleIds } from "@agentxm/extension-content/lint";
import { LockfileSchema, SettingsSchema } from "@agentxm/workspace-kernel/workspace-state";

import { makeMachineOutputSchema } from "../src/machine-output-schemas.js";

const schemas: ReadonlyArray<readonly [string, Schema.Top]> = [
  ["axm-lock.schema.json", LockfileSchema],
  ["settings.schema.json", SettingsSchema],
  ["skill.schema.json", SkillManifestSchema],
  ["mcp.schema.json", McpServerManifestSchema],
  ["subagent.schema.json", SubagentManifestSchema],
  ["pack.schema.json", PackManifestSchema],
  ["rule.schema.json", RuleManifestSchema],
  ["hook.schema.json", HookManifestSchema],
  ["knowledge.schema.json", KnowledgeManifestSchema],
  ["agent-extensions.schema.json", AgentExtensionsMetadataSchema],
];

// Effect emits `patternProperties` for `Schema.Record(KeyWithPattern, Value)`.
// For the single-pattern shape that Record always produces, `propertyNames` + `additionalProperties`
// is more idiomatic and also matches Record's strict runtime semantics — keys not matching the
// pattern are rejected, whereas bare `patternProperties` (without `additionalProperties: false`)
// silently allows them. When the key pattern matches a named definition, point `propertyNames`
// at it via `$ref` so the schema reads as "keys are NonPackExtensionFqn" rather than repeating
// the regex.
const isJsonObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const findDefinitionPattern = (definition: unknown): string | undefined => {
  if (!isJsonObject(definition)) return undefined;
  if (typeof definition["pattern"] === "string") return definition["pattern"];
  const allOf = definition["allOf"];
  if (Array.isArray(allOf)) {
    for (const entry of allOf) {
      const found = findDefinitionPattern(entry);
      if (found !== undefined) return found;
    }
  }
  return undefined;
};

const buildPatternRefIndex = (
  definitions: Readonly<Record<string, unknown>>,
): Map<string, string> => {
  const index = new Map<string, string>();
  for (const [name, def] of Object.entries(definitions)) {
    const pattern = findDefinitionPattern(def);
    if (pattern !== undefined && !index.has(pattern)) {
      index.set(pattern, `#/definitions/${name}`);
    }
  }
  return index;
};

const rewritePatternProperties = (
  node: unknown,
  patternRefs: ReadonlyMap<string, string>,
): unknown => {
  if (Array.isArray(node)) {
    return node.map((item) => rewritePatternProperties(item, patternRefs));
  }
  if (!isJsonObject(node)) {
    return node;
  }
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    out[key] = rewritePatternProperties(value, patternRefs);
  }
  const pp = out["patternProperties"];
  const collapsable =
    isJsonObject(pp) &&
    out["additionalProperties"] === undefined &&
    out["propertyNames"] === undefined &&
    out["properties"] === undefined;
  if (collapsable) {
    const entries = Object.entries(pp);
    if (entries.length === 1) {
      const entry = entries[0];
      if (entry !== undefined) {
        const [pattern, valueSchema] = entry;
        const ref = patternRefs.get(pattern);
        delete out["patternProperties"];
        out["propertyNames"] = ref !== undefined ? { $ref: ref } : { pattern };
        out["additionalProperties"] = valueSchema;
      }
    }
  }
  return out;
};

const lintRuleProperties = () =>
  Object.fromEntries(
    allLintCatalogRuleIds.map((ruleId) => [ruleId, { $ref: "#/definitions/LintRuleSeverity" }]),
  );

const exposeExactLintRuleProperties = (node: unknown): unknown => {
  if (Array.isArray(node)) {
    return node.map(exposeExactLintRuleProperties);
  }
  if (!isJsonObject(node)) return node;
  if (node["title"] === "Lint Rules Map") {
    return {
      ...node,
      properties: lintRuleProperties(),
      additionalProperties: false,
    };
  }
  const properties = Object.fromEntries(
    Object.entries(node).map(([key, value]) => [key, exposeExactLintRuleProperties(value)]),
  );
  return properties;
};

const toDraft07SchemaFile = (schema: Schema.Top) => {
  const document = JsonSchema.toDocumentDraft07(
    Schema.toJsonSchemaDocument(schema, { onExcessProperty: "error" }),
  );

  // These schemas are hosted at axm.sh and embedded in CLI help output. Keep
  // generation details in this script instead of emitting `$comment` into the
  // public JSON documents.
  const file = {
    $schema: "http://json-schema.org/draft-07/schema#",
    ...document.schema,
    ...(Object.keys(document.definitions).length > 0 ? { definitions: document.definitions } : {}),
  };

  return exposeExactLintRuleProperties(
    rewritePatternProperties(file, buildPatternRefIndex(document.definitions)),
  );
};

const writeSchema = (name: string, document: unknown) =>
  writeGenerated(`site-content/__generated__/schemas/${name}`, JSON.stringify(document), "json");

runGeneration(
  Effect.gen(function* () {
    for (const [name, schema] of schemas) yield* writeSchema(name, toDraft07SchemaFile(schema));
    yield* writeSchema("machine-output.schema.json", makeMachineOutputSchema());
    yield* Console.log(`\nGenerated ${schemas.length + 1} JSON schemas`);
  }),
);
