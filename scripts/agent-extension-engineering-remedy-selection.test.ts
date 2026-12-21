import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

it.effect(
  "the same finding offers a link repair and a separately selectable standalone guide",
  () =>
    Effect.sync(() => {
      const pattern = readFileSync(
        new URL(
          "../knowledge/agent-extension-engineering/src/patterns/select-from-findings.md",
          import.meta.url,
        ),
        "utf8",
      ).replace(/\s+/gu, " ");
      expect(pattern).toContain("2a (Recommended) · Link to the existing instructions");
      expect(pattern).toContain("2b · Ship a standalone migration guide");
      expect(pattern).toContain("`A 2` and `apply 2` select the recommendation");
      expect(pattern).toContain("`apply 2b` selects the standalone guide");
    }),
);
