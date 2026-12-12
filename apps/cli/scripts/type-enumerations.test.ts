import * as Result from "effect/Result";
import { describe, expect, it } from "vitest";

import { REGION_NAMES } from "@agentxm/workspace-kernel/agent-adapters";

import {
  BUILD_TIME_REGION_NAMES,
  buildRegionBlocks,
  rewriteManagedRegions,
} from "./type-enumerations.js";

describe("build-time region names", () => {
  it("never collide with the regions AXM writes into a workspace", () => {
    const runtime: ReadonlySet<string> = new Set(REGION_NAMES);

    expect(BUILD_TIME_REGION_NAMES.filter((name) => runtime.has(name))).toEqual([]);
  });
});

it("replaces only the region body and reports what it touched", () => {
  const blocks = buildRegionBlocks([
    {
      plural: "skills",
      pluralLabel: "Skills",
      pluralSentenceLabel: "skills",
      summary: "Package reusable agent skills.",
      standard: null,
    },
  ]);
  const source =
    "# Title\n\nIntro paragraph.\n\n<!-- axm:extension-type-list -->\n\nstale content\n\n" +
    "<!-- /axm:extension-type-list -->\n\nOutro.\n";
  const { content, regions } = Result.getOrThrow(rewriteManagedRegions(source, blocks));

  expect(regions).toEqual(["extension-type-list"]);
  expect(content).toContain("Intro paragraph.");
  expect(content).toContain("Outro.");
  expect(content).toContain(blocks["extension-type-list"]);
  expect(content).not.toContain("stale content");
});

it.each([
  "<!-- axm:extension-type-list -->",
  "<!-- axm:extension-type-list -->\n<!-- axm:extension-type-list -->\n<!-- /axm:extension-type-list -->",
])("rejects a missing or duplicated fence in %s", (source) => {
  expect(Result.isFailure(rewriteManagedRegions(source, buildRegionBlocks([])))).toBe(true);
});
