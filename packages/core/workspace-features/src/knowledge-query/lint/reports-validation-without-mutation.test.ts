import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { lintKnowledge } from "./lint-knowledge.js";
import { knowledgeDocument, makeKnowledgeFixtureWorkspace } from "../testing.js";

describe("Read-only Knowledge validation", () => {
  it.effect("validates every installed bundle by default and limits a named request", () => {
    const workspace = makeKnowledgeFixtureWorkspace({
      bundles: [
        { name: "platform", documents: { "guide.md": knowledgeDocument("# Platform\n") } },
        { name: "operations", documents: { "broken.md": "---\ntype: [broken\n---\n# Broken\n" } },
      ],
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          const selected = yield* lintKnowledge({ bundle: "platform" });
          expect(selected.bundleCount).toBe(1);
          expect(selected.document.valid).toBe(true);
          const all = yield* lintKnowledge({});
          expect(all.bundleCount).toBe(2);
          expect(all.document.valid).toBe(false);
          expect(all.document.diagnostics.some((finding) => finding.bundle === "operations")).toBe(
            true,
          );
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
  });

  for (const selection of ["installed", "authored"] as const)
    it.effect(`reports and clears ${selection} validation errors`, () => {
      const invalid = "---\ntype: [broken\n---\n# Broken\n";
      const workspace = makeKnowledgeFixtureWorkspace({
        bundles: [
          {
            name: "platform",
            documents: {
              "index.md": '---\nokf_version: "0.2"\n---\n# Platform\n\n[Broken](broken.md)\n',
              "broken.md": invalid,
            },
          },
        ],
      });
      return workspace
        .provide(
          Effect.gen(function* () {
            const settings = workspace.readSettings();
            const lockfile = workspace.readLockfileText();
            const validate = () =>
              selection === "installed"
                ? lintKnowledge({ bundle: "platform" })
                : lintKnowledge({ packagePath: "knowledge/platform" });

            const reported = yield* validate();
            expect(reported.document.valid).toBe(false);
            expect(reported.errorCount).toBeGreaterThan(0);
            const finding = reported.document.diagnostics.find(
              (item) => item.code === "invalid-frontmatter",
            );
            expect(finding).toMatchObject({
              bundle: "platform",
              ruleSet: "okf-conformance",
              conformanceRule: "parseable-frontmatter",
              severity: "error",
              relativePath: "broken.md",
            });
            expect(finding?.line).toBeGreaterThan(0);
            expect(finding?.column).toBeGreaterThan(0);
            expect(workspace.readFile("knowledge/platform/src/broken.md")).toBe(invalid);
            expect(workspace.readSettings()).toEqual(settings);
            expect(workspace.readLockfileText()).toBe(lockfile);

            workspace.writeDocument("broken.md", knowledgeDocument("# Corrected\n"));
            const cleared = yield* validate();
            expect(cleared.document).toEqual({ valid: true, diagnostics: [] });
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
    });

  it.effect("keeps missing resource warnings distinct from escaping resource errors", () => {
    const workspace = makeKnowledgeFixtureWorkspace({
      bundles: [
        {
          name: "platform",
          documents: {
            "resource.md": knowledgeDocument("# Resource\n", { resource: "./missing.txt" }),
          },
        },
      ],
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          const warned = yield* lintKnowledge({ bundle: "platform" });
          expect(warned.document).toMatchObject({
            valid: true,
            diagnostics: expect.arrayContaining([
              expect.objectContaining({
                code: "unresolved-resource",
                ruleSet: "agentxm-profile",
                severity: "warning",
                relativePath: "resource.md",
              }),
            ]),
          });
          workspace.writeDocument(
            "resource.md",
            knowledgeDocument("# Resource\n", { resource: "../outside.txt" }),
          );
          const refused = yield* lintKnowledge({ bundle: "platform" });
          expect(refused.document).toMatchObject({
            valid: false,
            diagnostics: expect.arrayContaining([
              expect.objectContaining({
                code: "escaping-resource",
                ruleSet: "registry-safety",
                severity: "error",
              }),
            ]),
          });
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
  });
});
