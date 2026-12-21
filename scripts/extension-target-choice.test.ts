import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

it.effect(
  "the release review example offers its three distinct targets together or individually",
  () =>
    Effect.sync(() => {
      const pattern = readFileSync(
        new URL(
          "../knowledge/agent-extension-engineering/src/patterns/scope-selector.md",
          import.meta.url,
        ),
        "utf8",
      );
      const choices = pattern.split("\n").filter((line) => line.startsWith("- **"));
      expect(choices).toHaveLength(4);
      expect(choices[0]).toContain("All 3 matches (Recommended)");
      expect(choices[0]).toContain("`all`");
      const individualChoices = choices.slice(1);
      for (const kind of ["skills", "knowledge", "packs"]) {
        expect(
          individualChoices.filter((choice) => choice.includes(`@example/${kind}/docs`)),
        ).toHaveLength(1);
      }
    }),
);
