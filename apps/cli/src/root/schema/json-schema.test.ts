import { describe, expect, it } from "@effect/vitest";
import { lookupField, schemaObject, standaloneSchema } from "./json-schema.js";

const document = {
  $defs: {
    complete: {
      type: "object",
      properties: {
        outcome: { const: "complete" },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              status: { enum: ["present", "absent"] },
              note: { type: ["string", "null"] },
            },
            required: ["status"],
          },
        },
      },
      required: ["outcome", "items"],
    },
    failed: {
      type: "object",
      properties: { outcome: { const: "failed" }, reason: { type: "string" } },
      required: ["outcome", "reason"],
    },
    unrelated: { type: "number" },
  },
};
const root = { anyOf: [{ $ref: "#/$defs/complete" }, { $ref: "#/$defs/failed" }] };

describe("offline schema navigation", () => {
  it("keeps union conditions and required and optional distinctions", () => {
    const status = lookupField(root, document, "items[].status");
    expect(status.alternatives).toEqual([
      {
        schema: { enum: ["present", "absent"] },
        required: true,
        conditions: ['outcome = "complete"'],
      },
    ]);
    const note = lookupField(root, document, "items[].note");
    expect(note.alternatives[0]?.required).toBe(false);
    expect(lookupField(root, document, "reason").alternatives).toEqual([
      { schema: { type: "string" }, required: true, conditions: ['outcome = "failed"'] },
    ]);
  });

  it("keeps only reachable definitions and preserves recursive references", () => {
    const recursive = {
      $defs: {
        ...document.$defs,
        node: {
          type: "object",
          properties: { next: { anyOf: [{ $ref: "#/$defs/node" }, { type: "null" }] } },
        },
      },
    };
    const output = standaloneSchema(recursive, { $ref: "#/$defs/node" });
    expect(Object.keys(schemaObject(output["$defs"]))).toEqual(["node"]);
    expect(JSON.stringify(output)).toContain('"$ref":"#/$defs/node"');
    expect(Object.keys(schemaObject(standaloneSchema(document, root)["$defs"]))).toEqual([
      "complete",
      "failed",
    ]);
  });
});
