import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { KnowledgeDiscovery } from "../knowledge-discovery.js";
import { knowledgeDocument, makeKnowledgeFixtureWorkspace } from "../testing.js";

describe("Selected Knowledge corpus", () => {
  const scope = "project" as const;
  it.effect(
    "includes instruction-hidden concepts, excludes disabled bundles, and observes later source edits",
    () => {
      const workspace = makeKnowledgeFixtureWorkspace({
        scope,
        bundles: [
          {
            name: "platform",
            instructionEntry: false,
            documents: { "session.md": knowledgeDocument("# Session\n\nOriginal.\n") },
          },
          {
            name: "disabled",
            enabled: false,
            documents: { "secret.md": knowledgeDocument("# Unselected\n") },
          },
        ],
      });
      return workspace
        .provide(
          Effect.gen(function* () {
            const beforeRead = workspace.snapshot();
            const first = yield* KnowledgeDiscovery.query({ scope });
            if (first.outcome !== "ready") throw new Error("Expected a page");
            expect(first.page.items.map((item) => item.ref.bundle)).toEqual([
              "@acme/knowledge/platform",
            ]);
            expect(workspace.snapshot()).toEqual(beforeRead);

            const revised = knowledgeDocument("# Session\n\nRevised searchable content.\n");
            workspace.writeDocument("session.md", revised);
            const afterSourceEdit = workspace.snapshot();
            const searched = yield* KnowledgeDiscovery.query({ scope, expression: "revised" });
            if (searched.outcome !== "ready") throw new Error("Expected a page");
            expect(searched.page.items.map((item) => item.ref.conceptId)).toEqual(["session"]);
            expect(searched.page.corpusFingerprint).not.toBe(first.page.corpusFingerprint);
            expect(workspace.snapshot()).toEqual(afterSourceEdit);
            expect(workspace.readFile("knowledge/platform/src/session.md")).toBe(revised);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
    },
  );
});
