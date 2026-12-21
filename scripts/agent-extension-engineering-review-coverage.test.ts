import { readFileSync } from "node:fs";

import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

it.effect("the report template demonstrates coverage before actionable findings", () =>
  Effect.sync(() => {
    const guide = readFileSync(
      new URL(
        "../knowledge/agent-extension-engineering/src/guides/reviewing-extensions.md",
        import.meta.url,
      ),
      "utf8",
    );
    for (const status of ["✅ Confirmed", "❌ Finding", "❔ Inconclusive", "➖ Not exercised"]) {
      expect(guide).toContain(status);
    }
    const example = guide.split("\n").filter((line) => line.startsWith(">"));
    const content = example.filter((line) => line.trim() !== ">");
    expect(content[0]).toMatch(/findings/i);
    expect(content[1]).toContain("Review coverage");
    expect(content[2]).toMatch(/❌.*Finding.*finding 1/i);
  }),
);
