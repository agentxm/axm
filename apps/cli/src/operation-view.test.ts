import { describe, expect, it } from "vitest";
import * as DateTime from "effect/DateTime";
import * as Option from "effect/Option";

import {
  makeOperationResult,
  operationPresentation,
  type JobStepArtifact,
  type OperationResult,
  type UnitResult,
  type OperationWarning,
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
      makeOperationResult({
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

it("shows all creation targets without presenting the package file count as a total", () => {
  const artifact: JobStepArtifact = {
    path: "mcps/design",
    scope: "project",
    change: "created",
    fileCount: 1,
    targets: [
      { path: "mcps/design/mcp.json", change: "created" },
      { path: "axm.json", change: "updated" },
    ],
  };
  const review = makeOperationResult({
    mode: "preview",
    atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
    name: "Create MCP extension",
    description: Option.none(),
    presentation: operationPresentation({
      imperative: "create",
      past: "Created",
      gerund: "Creating",
    }),
    units: [
      { id: "mcp-server:design", label: "design", state: "ready", proposal: "created", artifact },
    ],
  });
  const text = paint(planDoc(review, { verbosity: "normal" }));
  expect(text).toContain("mcps/design/mcp.json, axm.json");
  expect(text).not.toContain("1 file");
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
        makeOperationResult({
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

describe("a preview with unchanged units", () => {
  const unit = (
    name: string,
    change: JobStepArtifact["change"],
    warning?: OperationWarning,
  ): UnitResult<never> => {
    const artifact: JobStepArtifact = {
      path: `agent_extensions/${name}`,
      scope: "project",
      change,
      version: "1.0.0",
    };
    return {
      id: `skill:${name}`,
      label: name,
      state: "ready",
      proposal: change,
      artifact,
      ...(warning === undefined ? {} : { warnings: [warning] }),
    };
  };
  const review = makeOperationResult({
    mode: "preview",
    atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
    name: "Update extensions",
    description: Option.none(),
    presentation: operationPresentation({
      imperative: "update",
      past: "Updated",
      gerund: "Updating",
    }),
    units: [
      unit("advancing", "updated"),
      unit("steady", "unchanged"),
      unit("retiring", "unchanged", "@acme/skills/retiring is deprecated: No longer maintained."),
    ],
  });

  it("shows warnings for unchanged units and folds the rest", () => {
    const text = paint(planDoc(review, { verbosity: "normal" }));

    expect(text).toContain("retiring");
    expect(text).toContain("@acme/skills/retiring is deprecated: No longer maintained.");
    expect(text).not.toMatch(/steady/u);
    // The row with a warning is listed; only the other is folded and counted.
    expect(text).toMatch(/1 unchanged\s+--verbose to list/u);
    expect(text).not.toMatch(/2 unchanged/u);
    expect(text).toMatch(/retiring\s+1\.0\.0\s+unchanged/u);
  });

  it("combines retirement notices while keeping release withdrawals prominent", () => {
    const extensionRef = "@acme/packs/old";
    const at = DateTime.makeUnsafe("2026-09-18T12:00:00Z");
    const warnings: OperationWarning[] = [
      {
        extensionRef,
        deprecation: { reason: "obsolete", deprecatedAt: at, message: "Use the new pack." },
      },
      { extensionRef, archival: { archivedAt: at, message: "Publication closed." } },
      { extensionRef: "@acme/skills/legacy", archival: { archivedAt: at } },
      "Version 1.0.0 was yanked",
    ];
    const plan = { ...review, units: [{ ...unit("old", "unchanged"), warnings }] };
    const text = paint(planDoc(plan, { verbosity: "normal" }));
    expect(text).toContain(extensionRef + ", obsolete, archived");
    expect(text).toContain("1 archived extension");
    expect(text).toContain("@acme/skills/legacy");
    expect(text).toContain("Version 1.0.0 was yanked");
    expect(text).not.toMatch(/Use the new pack|Publication closed/u);
    const verbose = paint(planDoc(plan, { verbosity: "verbose" }));
    expect(verbose).toContain("Use the new pack.");
    expect(verbose).toContain("Publication closed.");
  });

  it("keeps each migration command intact in a narrow preview", () => {
    const units = ["packs", "skills", "knowledge"].map((kind) =>
      unit(kind, "unchanged", {
        extensionRef: `@acme/${kind}/legacy`,
        deprecation: {
          deprecatedAt: DateTime.makeUnsafe("2026-09-18T12:00:00Z"),
          reason: "superseded",
          replacement: { status: "available", fqn: `@acme/${kind}/current` },
        },
      }),
    );
    const text = paint(
      planDoc(
        { ...review, units },
        {
          verbosity: "normal",
          workspace: { scope: "user", directory: "project one", routes: () => true },
        },
      ),
      40,
    );
    expect(text).toContain("3 deprecated extensions");
    for (const kind of ["packs", "skills", "knowledge"]) {
      expect(text).toContain(
        `axm migrate --preview --directory 'project one' --scope user @acme/${kind}/legacy`,
      );
    }
  });

  it("keeps that row in the plan shown before a confirmation gate", () => {
    const gated: OperationResult = {
      ...review,
      mode: "apply",
      riskConditions: [{ level: "confirmable", id: "replaced-binding", detail: "Confirm." }],
    };
    const text = paint(planDoc(gated, { verbosity: "normal" }));

    expect(text).toContain("@acme/skills/retiring is deprecated: No longer maintained.");
    expect(text).toContain("steady");
    expect(text).toContain("Confirm.");
  });
});
