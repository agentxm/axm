import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import {
  CurrentWorkObserver,
  recordWork,
  withWork,
  type WorkObserver,
} from "./work-observation.js";

describe("direct work observation", () => {
  it.effect("keeps diagnostic callback failures from replacing product outcomes", () =>
    Effect.gen(function* () {
      const observer: WorkObserver = {
        record: () => {
          throw new Error("diagnostic record failure");
        },
        detailSelected: () => {
          throw new Error("diagnostic selection failure");
        },
      };
      const results = yield* Effect.gen(function* () {
        yield* recordWork({ kind: "axm.hash.content", attributes: {}, outcome: "success" });
        return {
          success: yield* withWork("axm.hash.content", Effect.succeed("product result")),
          failure: yield* withWork("axm.hash.content", Effect.fail("product failure")).pipe(
            Effect.exit,
          ),
          interrupted: yield* withWork("axm.hash.content", Effect.interrupt).pipe(Effect.exit),
        };
      }).pipe(Effect.provideService(CurrentWorkObserver, observer), Effect.withTracerEnabled(true));
      expect(results.success).toBe("product result");
      expect(results.failure).toEqual(Exit.fail("product failure"));
      expect(Exit.hasInterrupts(results.interrupted)).toBe(true);
    }),
  );
});
