import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { KnowledgeDiscovery } from "../knowledge-discovery.js";
import { knowledgeDocument, makeKnowledgeFixtureWorkspace } from "../testing.js";

describe("Bounded source evidence", () => {
  it.effect("aggregates matching passages and preserves source coordinates", () => {
    const workspace = makeKnowledgeFixtureWorkspace({
      bundles: [
        {
          name: "platform",
          documents: {
            "session.md": knowledgeDocument(
              "# Session\n\nAuthentication overview.\n\n## Details\n\nAuthentication implementation.\n",
              { tags: ["identity"] },
            ),
          },
        },
      ],
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          const bounded = yield* KnowledgeDiscovery.query({
            scope: "project",
            expression: "identity authentication",
            resultLimit: 1,
            passageLimit: 1,
            passageLength: 30,
          });
          if (bounded.outcome !== "ready") throw new Error("Expected a page");
          const page = bounded.page;
          expect(page.count).toBe(1);
          expect(page.items).toHaveLength(1);
          expect(page.items[0]?.matchedFields).toEqual(["body", "tag"]);
          expect(page.items[0]?.passages).toHaveLength(1);
          const passage = page.items[0]?.passages[0];
          expect(passage?.text.length).toBeLessThanOrEqual(30);
          expect(passage?.startLine).toBeGreaterThan(0);
          expect(passage?.endLine).toBeGreaterThanOrEqual(passage?.startLine ?? 0);
          expect(passage?.spans).toContainEqual(expect.objectContaining({ field: "body" }));

          const withoutPassages = yield* KnowledgeDiscovery.query({
            scope: "project",
            expression: "authentication",
            passageLimit: 0,
          });
          if (withoutPassages.outcome !== "ready") throw new Error("Expected a page");
          expect(withoutPassages.page.items[0]?.passages).toEqual([]);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
  });
});
