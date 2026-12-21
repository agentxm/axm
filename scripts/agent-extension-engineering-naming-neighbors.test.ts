import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

it.effect("authors reach the naming rule from the guides that settle a boundary", () =>
  Effect.sync(() => {
    const bundle = new URL("../knowledge/agent-extension-engineering/src/", import.meta.url);
    const pattern = readFileSync(new URL("patterns/neighboring-intent.md", bundle), "utf8");
    expect(pattern).toMatch(/^## Naming a neighbor$/m);
    for (const relationship of ["standalone: false", "recommendedPacks", "None"]) {
      expect(pattern).toContain(relationship);
    }
    for (const guide of [
      "guides/authoring-skills.md",
      "guides/extension-sets.md",
      "guides/authoring-readme.md",
    ]) {
      expect(readFileSync(new URL(guide, bundle), "utf8"), guide).toContain(
        "../patterns/neighboring-intent.md#naming-a-neighbor",
      );
    }
  }),
);
