import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { ListExtensions } from "./list-extensions.js";
import { makeInstalledSkillFixture } from "../testing.js";

describe("Installation deprecation guidance", () => {
  for (const row of [
    {
      label: "message and visible replacement",
      guidance: {
        reason: "superseded",
        message: "Use the replacement.",
        replacement: { status: "available", fqn: "@acme/skills/replacement" },
      },
    },
    {
      label: "message and unavailable replacement",
      guidance: {
        reason: "superseded",
        message: "Use the replacement when available.",
        replacement: { status: "unavailable" },
      },
    },
    {
      label: "message only",
      guidance: { reason: "other", message: "This extension is no longer maintained." },
    },
  ])
    it.effect(row.label, () => {
      const fixture = makeInstalledSkillFixture({
        index: {
          versions: [{ version: "1.0.0", published: "2026-01-01T00:00:00.000Z" }],
          deprecation: { deprecatedAt: "2026-03-01T00:00:00.000Z", ...row.guidance },
        },
      });
      return fixture
        .provide(
          Effect.gen(function* () {
            const result = yield* ListExtensions.query({ filter: "deprecated" });
            expect(result).toMatchObject({
              filter: "deprecated",
              count: 1,
              coverage: { eligible: 1, checked: 1, unknown: 0 },
              items: [
                { name: "review", assessment: { state: "deprecated", deprecation: row.guidance } },
              ],
            });
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    });
});
