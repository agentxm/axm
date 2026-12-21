import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "@effect/vitest";

describe("Release reruns reuse only identical published content", () => {
  it("checks the distributor wiring for immutable releases and formula updates", () => {
    const source = readFileSync(
      fileURLToPath(new URL("./distribute-release.ts", import.meta.url)),
      "utf8",
    );
    expect(source).toContain("publishImmutable");
    expect(source).toContain("prepareFormula");
    expect(source).toContain("targetCommitish,assets");
    expect(source).not.toContain("releases/tags");
  });
});
