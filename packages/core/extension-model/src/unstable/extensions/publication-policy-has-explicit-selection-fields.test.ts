import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Result from "effect/Result";
import { describe, expect, it } from "@effect/vitest";

import { PublishOptionsSchema } from "./index.js";

describe("publication policy contract", () => {
  for (const input of [
    {},
    { include: [] },
    { include: ["**"], exclude: [] },
    { exclude: ["*.json", "!config.json", "*.json"] },
  ]) {
    it.effect(`preserves ${JSON.stringify(input)}`, () =>
      Effect.sync(() => {
        expect(
          Schema.decodeUnknownSync(PublishOptionsSchema, { onExcessProperty: "error" })(input),
        ).toEqual(input);
      }),
    );
  }
  for (const input of [{ ignore: [] }, { exclude: [""] }, { include: ["src/\ndist/"] }]) {
    it.effect(`rejects ${JSON.stringify(input)}`, () =>
      Effect.sync(() => {
        expect(
          Result.isFailure(
            Schema.decodeUnknownResult(PublishOptionsSchema, { onExcessProperty: "error" })(input),
          ),
        ).toBe(true);
      }),
    );
  }
});
