import { describe, expect, it } from "@effect/vitest";
import { expectTypeOf } from "vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Exit from "effect/Exit";
import {
  CurrentWorkObserver,
  observeAdmission,
  recordWork,
  withWork,
  type WorkObserver,
  type WorkFact,
} from "./work-observation.js";

describe("work observation", () => {
  it.effect("distinguishes two-argument calls by the effect and preserves their channels", () =>
    Effect.gen(function* () {
      const facts: WorkFact[] = [];
      const observer: WorkObserver = {
        record: (fact) => facts.push(fact),
        detailSelected: () => false,
      };
      const operation = Effect.succeed(7);
      const direct = withWork(operation, "axm.hash.content");
      const piped = operation.pipe(withWork("axm.hash.content", { timed: false }));
      expect(
        yield* Effect.all([direct, piped]).pipe(
          Effect.provideService(CurrentWorkObserver, observer),
        ),
      ).toEqual([7, 7]);
      expect(facts.map((fact) => fact.kind)).toEqual(["axm.hash.content", "axm.hash.content"]);
      expect(facts[0]?.durationMillis).toBeDefined();
      expect(facts[1]?.durationMillis).toBeUndefined();
    }),
  );

  it("retains the result, failure and service types in both forms", () => {
    const read = Effect.flatMap(FileSystem.FileSystem, (fs) => fs.readFileString("input"));
    const direct = withWork(read, "axm.io.read-file", { timed: false });
    const piped = read.pipe(withWork("axm.io.read-file"));
    expectTypeOf(direct).toEqualTypeOf(read);
    expectTypeOf(piped).toEqualTypeOf(read);
  });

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
          success: yield* withWork(Effect.succeed("product result"), "axm.hash.content"),
          failure: yield* withWork(Effect.fail("product failure"), "axm.hash.content").pipe(
            Effect.exit,
          ),
          interrupted: yield* withWork(Effect.interrupt, "axm.hash.content").pipe(Effect.exit),
        };
      }).pipe(Effect.provideService(CurrentWorkObserver, observer), Effect.withTracerEnabled(true));
      expect(results.success).toBe("product result");
      expect(results.failure).toEqual(Exit.fail("product failure"));
      expect(Exit.hasInterrupts(results.interrupted)).toBe(true);
    }),
  );
});

describe("admission observation", () => {
  it.effect("ends at lock entry or the failed wait, independently of the protected work", () =>
    Effect.gen(function* () {
      const facts: WorkFact[] = [];
      const observer: WorkObserver = {
        record: (fact) => facts.push(fact),
        detailSelected: () => false,
      };
      const attempt = (wait: Effect.Effect<void, string>) =>
        observeAdmission("axm.admission.transaction-ledger", (entered) =>
          wait.pipe(Effect.andThen(entered), Effect.andThen(Effect.fail("work failed"))),
        ).pipe(Effect.provideService(CurrentWorkObserver, observer), Effect.exit);

      expect(yield* attempt(Effect.fail("wait failed"))).toEqual(Exit.fail("wait failed"));
      expect(Exit.hasInterrupts(yield* attempt(Effect.interrupt))).toBe(true);
      expect(yield* attempt(Effect.void)).toEqual(Exit.fail("work failed"));
      expect(facts.map((fact) => fact.outcome)).toEqual(["failure", "interrupted", "success"]);
    }),
  );
});
