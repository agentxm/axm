import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { HELP_TOPICS } from "../../__generated__/help-topics.js";

it.effect(
  "an author can distinguish a walkthrough fixture from a CI fixture and inspect the selection",
  () =>
    Effect.sync(() => {
      expect(HELP_TOPICS.authoring).toContain("axm help publish");
      const publish = HELP_TOPICS.publish.replace(/\s+/gu, " ");
      expect(publish).toMatch(/fixture.*README walkthrough belongs in the archive/iu);
      expect(publish).toMatch(/fixture used only by the author's CI can stay in the repository/iu);
      expect(publish).toContain("axm publish --preview --json");
    }),
);
