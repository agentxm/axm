import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as SchemaRepresentation from "effect/SchemaRepresentation";
import * as Layer from "effect/Layer";
import { outputState, makeTestOutputStreams } from "../../screen/index.js";
import { handleSchemaPath } from "./command.js";

const capture = (path: ReadonlyArray<string>, field?: string) =>
  Effect.gen(function* () {
    const streams = makeTestOutputStreams();
    const layer = Layer.provide(outputState({ machine: true }), streams.layer);
    yield* handleSchemaPath(path, field, true).pipe(Effect.provide(layer));
    return streams.state.stdout.join("");
  });
const decodeObject = Schema.decodeUnknownSync(
  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
);
const validator = (document: Record<string, unknown>) =>
  Schema.decodeUnknownSync(
    Schema.toType(
      SchemaRepresentation.fromJsonSchemaDocument(
        {
          dialect: "draft-2020-12",
          schema: document,
          definitions: Schema.decodeUnknownSync(
            Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Unknown)),
          )(document["$defs"] ?? {}),
        },
        { patterns: "apply" },
      ),
    ),
  );

describe("passive command schema discovery", () => {
  it.effect("restricts unchanged update fields to the selected resolution", () =>
    Effect.gen(function* () {
      for (const field of ["result.units[].state", "result.units[].artifact.change"]) {
        const exported = yield* capture(["update"], field);
        expect(exported, field).toContain("selected resolution");
        expect(validator(decodeObject(exported))("unchanged")).toBe("unchanged");
      }
    }),
  );

  it.effect(
    "exports a standalone actual stdout schema including scalar, error, and formatter alternatives",
    () =>
      Effect.gen(function* () {
        const document = decodeObject(yield* capture(["view"]));
        expect(document["x-axm-validates"]).toBe("stdout");
        const decode = validator(document);
        const stdout = { ok: true, mode: "query", outcome: "completed", result: "1.2.0" };
        expect(decode(stdout)).toEqual(stdout);
        expect(() => decode("1.2.0")).toThrow();
        const error = { ok: false, code: "not_found", title: "Not found", detail: "No target." };
        expect(decode(error)).toEqual(error);
        const help = { type: "help", description: "View", usage: "axm view [flags]", flags: [] };
        expect(decode(help)).toEqual(help);
        const selected = decodeObject(yield* capture(["view"], "result"));
        expect(selected["x-axm-validates"]).toBe("field-value");
        expect(validator(selected)("1.2.0")).toBe("1.2.0");
      }),
  );
});
