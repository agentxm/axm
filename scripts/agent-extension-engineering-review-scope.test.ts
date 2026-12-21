import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

it.effect(
  "the guidance leaves the choice of material questions with the reviewer within the caller's focus",
  () =>
    Effect.sync(() => {
      const guide = readFileSync(
        new URL(
          "../knowledge/agent-extension-engineering/src/guides/reviewing-extensions.md",
          import.meta.url,
        ),
        "utf8",
      ).replace(/\s+/gu, " ");
      expect(guide).toContain("Honor the caller's focus");
      expect(guide).toContain("choose what deserves inspection");
      expect(guide).toContain("State what you examined");
      expect(guide).toContain(
        "root `README.md` of each independently discoverable extension in scope",
      );
      expect(guide).toContain("what it provides, what to install, and how to try it");
      expect(guide).toContain("An excerpt that omits a README leaves its presence open");
      expect(guide).toContain("one clear owner shows a lapse in following the rule");
      expect(guide).toContain("neither can determine who should write the note");
      expect(guide).toContain("the finding belongs to the rule");
    }),
);
