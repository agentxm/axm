import { describe, expect, it } from "vitest";
import * as Option from "effect/Option";

import {
  makeOperationResolution,
  type JobStepArtifact,
} from "@agentxm/workspace-kernel/operations";

import { operationDoc } from "./operation-view.js";
import { paintText } from "./screen/paint-text.js";
import { asciiGlyphs } from "./screen/glyphs.js";

const paint = (doc: ReturnType<typeof operationDoc>, width = 160): string =>
  paintText(doc, { width, colors: false, glyphs: asciiGlyphs }).join("\n");

const compactText = (text: string): string => text.replace(/\s+/gu, "");

it("reports preserved-original recovery addresses whole on a narrow terminal", () => {
  const text = paint(
    operationDoc(
      makeOperationResolution({
        name: "Remove agent",
        description: Option.none(),
        mode: "apply",
        atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
        units: [{ id: "review", label: "review", state: "committed" }],
        recovery: {
          retained: [],
          entries: [
            {
              originalPath: "/workspace/native.json",
              recoveryPath: "/workspace/.axm-retired-id/native.json",
              kind: "retired-entry",
            },
          ],
          actions: [],
        },
      }),
      { verbosity: "normal" },
    ),
    40,
  );
  expect(compactText(text)).toContain(
    compactText("/workspace/native.json /workspace/.axm-retired-id/native.json"),
  );
});

describe("modified since last write", () => {
  it("marks only the targets whose replaced bytes were edited", () => {
    const artifact: JobStepArtifact = {
      path: "CLAUDE.md",
      scope: "project",
      change: "updated",
      targets: [
        { path: "CLAUDE.md", change: "updated", lastWrite: "modified" },
        { path: "GEMINI.md", change: "updated", lastWrite: "matches" },
      ],
    };
    const text = paint(
      operationDoc(
        makeOperationResolution({
          name: "Sync workspace",
          description: Option.none(),
          mode: "apply",
          atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
          units: [{ id: "instructions", label: "instruction files", state: "committed", artifact }],
        }),
        { verbosity: "normal" },
      ),
    );
    expect(text).toContain("CLAUDE.md (modified since last write), GEMINI.md");
    expect(text).not.toContain("GEMINI.md (modified since last write)");
  });
});
