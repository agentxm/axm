import { describe, expect, it } from "vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import type { PublishResultItem } from "@agentxm/workspace-features/publishing";

import { operationDoc } from "./operation-view.js";
import { initResultDoc, initTitleDoc } from "./root/init/view.js";
import { paintText, type Lines } from "./screen/index.js";
import { stripTerminalFormatting } from "./screen/width.js";
import { anOperation, aUnit, updateVerb } from "./test-support/gallery/samples/builders.js";
import {
  admittedSet,
  codeReview,
  publishFrame,
  reviewer,
  triage,
} from "./test-support/gallery/samples/publish-results.js";
import {
  initializedOutcome,
  previewOutcome,
} from "./test-support/gallery/samples/setup-records.js";

export const specification = defineSpecification({
  requirement: "cli/milestones-reflect-outcomes",
  title: "Friendly terminal milestones reflect the actual outcome",
  statement:
    "With emoji enabled, AXM shall greet a person starting interactive workspace setup and reserve celebratory marks for confirmed new workspaces, newly published releases and unchanged update selections, withholding them from quiet output, previews, warnings and incomplete outcomes.",
  class: "human-factors",
  role: "experience",
  goals: ["actionable-diagnostics"],
  boundary: "memory",
  boundaryRationale:
    "The rendered human views decide how to present the supplied setup, publication and operation outcomes.",
  methods: ["example"],
  derivedFrom: ["cli/operation-review-reports-proposals", "cli/quiet-keeps-actionable-results"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const paint = (doc: Lines) =>
  stripTerminalFormatting(paintText(doc, { width: 120, colors: true, emoji: true }).join("\n"));

describe("Terminal milestones", () => {
  it("welcomes a new workspace and celebrates only the completed setup", () => {
    const title = { where: "/project", scope: "project", welcome: true } as const;
    expect(paint(initTitleDoc({ ...title, preview: false }))).toMatch(/👋 +Welcome to AXM!/u);
    expect(paint(initTitleDoc({ ...title, preview: true }))).not.toContain("👋");
    const options = {
      settingsExist: false,
      verbosity: "normal",
      suggestions: [],
      displayDirectory: (path: string) => path,
    } as const;
    expect(paint(initResultDoc(initializedOutcome, options))).toMatch(
      /🎉 +Initialized workspace for Claude Code/u,
    );
    expect(paint(initResultDoc(previewOutcome, options))).not.toContain("🎉");
    expect(
      paint(initResultDoc(initializedOutcome, { ...options, settingsExist: true })),
    ).not.toContain("🎉");
    expect(
      paint(initResultDoc(initializedOutcome, { ...options, verbosity: "quiet" })),
    ).not.toContain("🎉");
  });

  it("celebrates a confirmed upload once and leaves attention on unconfirmed work", () => {
    const published: PublishResultItem = {
      ...codeReview,
      phase: "upload_execution",
      status: "success",
      settlement: "response",
    };
    const frame = (...results: PublishResultItem[]) =>
      paint(publishFrame({ mode: "apply", publicationSet: admittedSet(results), results }));
    expect(frame(published, triage)).toMatch(/🚀 +Published 1 extension/u);
    expect(frame(triage)).not.toContain("🚀");
    const partial = frame(published, {
      ...reviewer,
      phase: "upload_execution",
      status: "unknown",
      reason: "settlement_unresolved",
      settlement: "unresolved",
    });
    expect(partial).toContain("Partially published");
    expect(partial).not.toContain("🚀");
  });

  it("marks a clean update selection without claiming that every installation is current", () => {
    const selected = aUnit("skills/review", { state: "unchanged", proposal: "unchanged" });
    const receipt = (...units: (typeof selected)[]) =>
      paint(
        operationDoc(
          anOperation({
            name: "Update selected skills",
            verb: { ...updateVerb, unchanged: "No resolution changes" },
            units,
          }),
          { verbosity: "normal" },
        ),
      );
    const current = receipt(selected);
    expect(current).toMatch(/✨ +No resolution changes/u);
    expect(current).not.toMatch(/✔|up to date/iu);
    expect(receipt({ ...selected, warnings: ["Review the pinned version"] })).not.toContain("✨");
    expect(receipt(selected, aUnit("skills/other", { state: "skipped" }))).not.toContain("✨");
    expect(receipt()).not.toContain("✨");
  });
});
