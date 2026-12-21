import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { SESSION_ACCESS_TOKEN, makeTokenSpecContext } from "../../test-support/token-harness.js";
import { handleToken } from "./token.js";

describe("Explicit token output", () => {
  for (const mode of ["raw output for a pipe", "interactive terminal"] as const) {
    it.effect(mode, () => {
      const context = makeTokenSpecContext({ interactive: mode === "interactive terminal" });
      return Effect.gen(function* () {
        yield* handleToken(mode === "interactive terminal" ? {} : { plain: true });

        const stdout = context.state.docs.filter((e) => e.channel === "stdout").map((e) => e.doc);
        expect([...context.state.credentials, ...stdout]).toEqual([`${SESSION_ACCESS_TOKEN}\n`]);
        expect(context.state.results).toEqual([]);

        expect(context.stderr()).not.toContain(SESSION_ACCESS_TOKEN);
      }).pipe(Effect.provide(context.layer));
    });
  }
});
