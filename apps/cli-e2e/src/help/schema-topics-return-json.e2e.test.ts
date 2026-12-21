import * as fs from "node:fs";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import { makeDirectoryFixture } from "../test-support/directory-harness.js";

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
