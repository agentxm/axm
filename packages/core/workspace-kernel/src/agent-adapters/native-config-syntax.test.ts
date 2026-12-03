import { describe, expect, it } from "@effect/vitest";
import * as Predicate from "effect/Predicate";
import * as Effect from "effect/Effect";
import {
  parseNativeConfigRoot,
  withNativeConfigReadView,
  type NativeConfigRootFailure,
} from "./native-config-syntax.js";

const parse = (format: "json" | "jsonc", raw: string) =>
  parseNativeConfigRoot({
    format,
    raw,
    onFailure: (failure): NativeConfigRootFailure => failure,
  });

describe("native config root grammar", () => {
  it.effect("does not let one consumer mutate another consumer's parsed snapshot", () =>
    withNativeConfigReadView(
      Effect.gen(function* () {
        const raw = '{"servers":{"context":{"command":"node"}}}';
        const first = yield* parse("json", raw);
        const servers = first["servers"];
        if (!Predicate.isObject(servers)) return expect.fail("Expected parsed servers object");
        servers["context"] = { command: "foreign mutation" };
        expect(yield* parse("json", raw)).toEqual({ servers: { context: { command: "node" } } });
      }),
    ),
  );

  it.effect("keeps a strict JSON reader's grammar when a JSONC reader shared the text", () =>
    withNativeConfigReadView(
      Effect.gen(function* () {
        const raw = '{ // comment\n "servers": {} }';
        expect(yield* parse("jsonc", raw)).toEqual({ servers: {} });
        expect(yield* Effect.flip(parse("json", raw))).toMatchObject({ reason: "syntax" });
      }),
    ),
  );
});
