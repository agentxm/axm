import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "@effect/vitest";

import { readReleaseWorkflow } from "./release-workflow-graph.js";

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
