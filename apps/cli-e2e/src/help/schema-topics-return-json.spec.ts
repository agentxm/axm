import * as fs from "node:fs";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import { makeDirectoryFixture } from "../test-support/directory-harness.js";

export const specification = defineSpecification({
  requirement: "cli/help/schema-topics-return-json",
  title: "Schema topics expose the published JSON schema",
  statement:
    "When a schema help topic is requested, AXM shall return the published schema as parseable JSON, directly in ordinary output and as a structured schema object in a json-schema topic result in machine output.",
  class: "functional",
  role: "interface",
  goals: ["machine-automation"],
  boundary: "process",
  boundaryRationale:
    "Actual CLI output is decoded and compared with the published schema artifacts, detecting Markdown wrapping or unrelated schema content.",
  methods: ["contract", "decision-table"],
  derivedFrom: ["apps/cli/help/README.md", "apps/cli/src/root/help/command.test.ts"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const topicDocument = Schema.Struct({
  ok: Schema.Literal(true),
  result: Schema.Struct({
    topic: Schema.String,
    kind: Schema.Literal("json-schema"),
    schema: Schema.Record(Schema.String, Schema.Unknown),
  }),
});
const schemaRoot = new URL("../../../cli/site-content/__generated__/schemas/", import.meta.url);
const schemas = fs.readdirSync(schemaRoot).filter((name) => name.endsWith(".schema.json"));

describe("Schema help topics", () => {
  // Ordinary output proves every topic returns its own published schema; the
  // machine row proves the json-schema envelope for one representative topic.
  it.each([
    { machine: false, published: schemas },
    { machine: true, published: schemas.slice(0, 1) },
  ])(
    "returns published schemas with machine=$machine",
    async ({ machine, published }) => {
      const fixture = makeDirectoryFixture();
      try {
        expect(published.length).toBeGreaterThan(0);
        for (const schema of published) {
          const topic = `${schema.slice(0, -".schema.json".length)}-schema`;
          const result = await fixture.run(["help", topic, ...(machine ? ["--json"] : [])]);
          expect(result.exitCode, result.stdout + result.stderr).toBe(0);
          const actual: unknown = machine
            ? Schema.decodeUnknownSync(topicDocument)(JSON.parse(result.stdout)).result.schema
            : JSON.parse(result.stdout);
          const expected: unknown = JSON.parse(
            fs.readFileSync(new URL(schema, schemaRoot), "utf8"),
          );
          expect(actual, topic).toEqual(expected);
        }
      } finally {
        fixture.cleanup();
      }
    },
    60_000,
  );
});
