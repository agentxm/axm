import { describe, expect, it } from "vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import {
  makeOperationResolution,
  operationPresentation,
  type JobStepArtifact,
  type Plan,
} from "@agentxm/workspace-kernel/operations";

import { operationDoc, planDoc } from "./operation-view.js";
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

describe("a preview of current units", () => {
  const step = (name: string, change: JobStepArtifact["change"], warning?: string) => {
    const artifact: JobStepArtifact = {
      path: `agent_extensions/${name}`,
      scope: "project",
      change,
      version: "1.0.0",
    };
    const run = Effect.succeed({ result: "success" as const, message: name, artifact });
    return warning === undefined
      ? { key: `skill:${name}`, label: name, readiness: "ready" as const, artifact, run }
      : {
          key: `skill:${name}`,
          label: name,
          readiness: "warn" as const,
          warnMessage: warning,
          artifact,
          run,
        };
  };
  const plan: Plan = {
    _tag: "Plan",
    name: "Update extensions",
    description: Option.none(),
    presentation: operationPresentation({
      imperative: "update",
      past: "Updated",
      gerund: "Updating",
    }),
    jobs: [
      {
        concurrency: 1,
        steps: [
          step("advancing", "updated"),
          step("steady", "unchanged"),
          step(
            "retiring",
            "unchanged",
            "@acme/skills/retiring is deprecated: No longer maintained.",
          ),
        ],
      },
    ],
  };

  it("keeps the row and warning of a current unit that carries one, and folds the rest", () => {
    const text = paint(planDoc(plan, { mode: "preview", verbosity: "normal" }));

    expect(text).toContain("retiring");
    expect(text).toContain("@acme/skills/retiring is deprecated: No longer maintained.");
    expect(text).not.toMatch(/steady/u);
    expect(text).toMatch(/1 extension already current/u);
  });

  it("keeps that row in the plan shown before a confirmation gate", () => {
    const gated: Plan = {
      ...plan,
      riskConditions: [{ level: "confirmable", id: "replaced-binding", detail: "Confirm." }],
    };
    const text = paint(planDoc(gated, { mode: "apply", verbosity: "normal" }));

    expect(text).toContain("@acme/skills/retiring is deprecated: No longer maintained.");
    expect(text).not.toMatch(/steady/u);
    expect(text).toMatch(/1 extension already current/u);
  });
});
