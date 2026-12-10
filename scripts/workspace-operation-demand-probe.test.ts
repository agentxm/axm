import * as fs from "node:fs";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { expect, it } from "@effect/vitest";
import {
  challengeReader,
  demandComparisons,
  secondConsumerWork,
} from "../benchmarks/workspace-observation-demand-probe.js";

const current = Context.Reference<object | undefined>(
  "@agentxm/workspace-kernel/operations/observation-cell/CurrentObservationScope",
  { defaultValue: () => undefined },
);

it.effect(
  "a second consumer exposes an uncached port and a differing answer while the original caller receives its own result",
  () =>
    Effect.gen(function* () {
      let count = 0;
      const probe = Effect.sync(() => {
        const bytes = fs.readFileSync(new URL(import.meta.url));
        secondConsumerWork("readFile");
        return { size: bytes.length, ordinal: ++count };
      });
      const cached = yield* Effect.cached(probe);
      const settings = challengeReader("settings", {
        defective: () => probe,
        shared: () => cached,
      });
      yield* Effect.gen(function* () {
        expect((yield* settings.defective()).ordinal).toBe(1);
        expect((yield* settings.shared()).ordinal).toBe(3);
      }).pipe(Effect.provideService(current, { readers: { settings }, isActive: () => true }));
      expect(demandComparisons()["settings.defective"]).toEqual({
        compared: 1,
        failedAnswers: 1,
        underlying: { readFile: 1 },
      });
      expect(demandComparisons()["settings.shared"]).toEqual({
        compared: 1,
        failedAnswers: 0,
        underlying: {},
      });
      expect(count).toBe(3);
      yield* settings.defective();
      expect(count).toBe(4);
      expect(demandComparisons()["settings.defective"]?.compared).toBe(1);
    }),
);
