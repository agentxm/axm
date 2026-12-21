import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { KnowledgeDiscovery } from "../knowledge-discovery.js";
import { knowledgeDocument, makeKnowledgeFixtureWorkspace } from "../testing.js";

describe("Lexical Knowledge search", () => {
  const cases = [
    { input: "AUTHENTICATION café", ids: ["session"] },
    { input: "sessionFlow", ids: ["session"] },
    { input: '"session flow"', ids: ["session"] },
    { input: 'literal:"session-flow"', ids: ["session"] },
    { input: '"authentication session"', ids: [] },
    { input: "auth", ids: [] },
    { input: 'literal:"session flow"', ids: [] },
  ];
  for (const example of cases)
    it.effect(example.input, () => {
      const workspace = makeKnowledgeFixtureWorkspace({
        bundles: [
          {
            name: "platform",
            documents: {
              "session.md": knowledgeDocument("# Session-flow\n\nCafe\u0301 guidance.\n", {
                description: "Authentication",
              }),
              "other.md": knowledgeDocument("# Unrelated\n\nAuthorization sessionless wording.\n"),
            },
          },
        ],
      });
      return workspace
        .provide(
          Effect.gen(function* () {
            const result = yield* KnowledgeDiscovery.query({
              scope: "project",
              expression: example.input,
            });
            if (result.outcome !== "ready") throw new Error("Expected a page");
            expect(result.page.items.map((item) => item.ref.conceptId)).toEqual(example.ids);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
    });
});
