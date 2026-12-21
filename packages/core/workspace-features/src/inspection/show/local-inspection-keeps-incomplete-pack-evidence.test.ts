import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { LocalInspection } from "../index.js";
import { makeAuthoredPackFixture } from "../testing.js";

describe("Incomplete Pack evidence", () => {
  for (const damage of ["absent", "malformed"])
    it.effect(damage, () => {
      const fixture = makeAuthoredPackFixture();
      if (damage === "absent") fixture.remove("packs/toolkit/pack.json");
      else fixture.writeFile("packs/toolkit/pack.json", "{broken");
      return fixture
        .provide(
          Effect.gen(function* () {
            const result = yield* LocalInspection.query({
              selection: { kind: "identities", identities: ["toolkit"] },
              types: ["pack"],
            });
            expect(result.requests[0]?.code).toBe(0);
            expect(result.items[0]).toMatchObject({
              editing: { kind: "authored-source" },
              desired: { state: "reached", direct: true, coverage: { state: "partial" } },
              accepted: { state: "not-applicable" },
              observed: { coverage: { state: "partial" } },
            });
            expect(result.observationDiagnostics.length).toBeGreaterThan(0);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    });
});
