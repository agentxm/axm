import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification, defineBoundEvidence } from "@agentxm/specification-metadata";
import { readReleaseWorkflow } from "./release-workflow-graph.js";

export const specification = defineSpecification({
  requirement: "system/process/release-publication-preserves-newer-versions",
  title: "Release publication preserves newer distribution versions",
  statement:
    "The canonical release workflow shall serialize publications across tags, retain pending runs when another run arrives and stop an older candidate as superseded when a newer npm latest or Homebrew formula version is observed, without moving those publications backward or attempting historical distribution repair.",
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
    gate: "test: axm:test (scripts/release-publication.test.ts, scripts/release-npm-publication.test.ts, scripts/release-homebrew.test.ts)",
    verifies:
      "Exercises older candidates before publication and at owner write boundaries plus equal-version formula conflicts.",
  },
]);

describe("Release publication preserves newer distribution versions", () => {
  it("queues publications without replacing pending runs and checks versions at distribution", () => {
    const workflow = readReleaseWorkflow();
    expect(workflow.concurrency).toEqual({
      group: "canonical-release-publication",
      "cancel-in-progress": false,
      queue: "max",
    });
    const source = readFileSync(
      fileURLToPath(new URL("./distribute-release.ts", import.meta.url)),
      "utf8",
    );
    expect(source).toContain("guardPublicationVersion");
    expect(source).toContain("latestGuard");
  });
});
