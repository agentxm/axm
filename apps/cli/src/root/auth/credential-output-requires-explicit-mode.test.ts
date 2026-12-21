import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { getAppError } from "../../test-support/test-helpers.js";
import { makeTokenSpecContext } from "../../test-support/token-harness.js";
import { handleToken } from "./token.js";

const refusals = [
  { name: "JSON output", options: { json: true }, plain: undefined },
  { name: "human output for a pipe", options: {}, plain: false },
] as const;

describe("Credential output admission", () => {
  for (const { name, options, plain } of refusals) {
    it.effect(`token show: ${name}`, () => {
      // Signed out: a credential lookup before admission would surface as
      // an authentication failure instead of a usage failure.
      const context = makeTokenSpecContext({ ...options, signedIn: false });
      const args = plain === undefined ? {} : { plain };
      return Effect.gen(function* () {
        const failure = yield* handleToken(args).pipe(Effect.flip);

        expect(getAppError(failure).code).toBe("usage");
        expect(context.state.credentials).toEqual([]);
        expect(context.state.results).toEqual([]);
      }).pipe(Effect.provide(context.layer));
    });
  }
});
