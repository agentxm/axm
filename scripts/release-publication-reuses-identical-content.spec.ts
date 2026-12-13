import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification, defineBoundEvidence } from "@agentxm/specification-metadata";

export const specification = defineSpecification({
  requirement: "system/process/release-publication-reuses-identical-content",
  title: "Release reruns reuse only identical published content",
  statement:
    "A rerun of one release coordinate shall verify and reuse identical published content, publish missing outputs and reject conflicting bytes or failed existence queries without overwriting published outputs.",
  class: "process",
  role: "supporting",
  goals: ["trustworthy-distribution", "dependable-change-process"],
  boundary: "repository",
  boundaryRationale:
    "Canonical publication adapters and bound failure-injection tooling provide evidence without publishing a real release.",
  methods: ["contract"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});
export const boundEvidence = defineBoundEvidence([
  {
    gate: "test: axm:test (scripts/release-publication.test.ts, scripts/release-npm-publication.test.ts, scripts/release-github-release-api.test.ts, scripts/release-homebrew.test.ts)",
    verifies:
      "Exercises absent and identical outputs, integrity conflicts, failed existence reads, and partial publication reruns.",
  },
]);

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
