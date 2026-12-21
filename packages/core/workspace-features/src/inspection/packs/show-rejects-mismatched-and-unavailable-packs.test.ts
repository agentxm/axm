import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { LocalInspection } from "../index.js";
import { makeAuthoredPackFixture } from "../testing.js";

describe("Pack target and manifest validation", () => {
  for (const row of [
    { label: "absent target", target: "absent", code: 3, damage: "none" },
    { label: "wrong-type identity", target: "@acme/skills/toolkit", code: 3, damage: "none" },
    { label: "foreign-owner identity", target: "@other/packs/toolkit", code: 3, damage: "none" },
    { label: "missing manifest", target: "toolkit", code: 0, damage: "missing" },
    { label: "malformed manifest", target: "toolkit", code: 0, damage: "malformed" },
    { label: "different manifest identity", target: "toolkit", code: 6, damage: "identity" },
  ])
    it.effect(row.label, () => {
      const fixture = makeAuthoredPackFixture();
      if (row.damage === "missing") fixture.remove("packs/toolkit/pack.json");
      if (row.damage === "malformed") fixture.writeFile("packs/toolkit/pack.json", "{broken");
      if (row.damage === "identity")
        fixture.writeFile(
          "packs/toolkit/pack.json",
          JSON.stringify({
            owner: "@other",
            name: "toolkit",
            type: "pack",
            version: "1.0.0",
            description: "Different package",
            dependencies: {},
          }),
        );
      return fixture
        .provide(
          Effect.gen(function* () {
            const result = yield* LocalInspection.query({
              selection: { kind: "identities", identities: [row.target] },
              types: ["pack"],
            });
            expect(result.requests[0]?.code).toBe(row.code);
            if (row.code === 0) {
              expect(result.items[0]?.identity.fqn).toBe("@acme/packs/toolkit");
              expect(result.items[0]?.observed.coverage.state).toBe("partial");
            } else expect(result.items).toEqual([]);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    });
});
