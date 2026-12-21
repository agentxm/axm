import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";

import { KNOWLEDGE_DISCOVERY_CAPABILITIES } from "../knowledge-capabilities.js";
import { KnowledgeDiscovery } from "../knowledge-discovery.js";
import { knowledgeDocument, makeKnowledgeFixtureWorkspace } from "../testing.js";

const maximum = KNOWLEDGE_DISCOVERY_CAPABILITIES.limits.maximumPageSize;

/** Query and search are one operation: a search is a query by expression. */
const run = (resultLimit: number) =>
  KnowledgeDiscovery.query({ scope: "project", expression: "session", resultLimit });

describe("Published concept result limits", () => {
  it.effect("query enforces the advertised range and page limit", () => {
    const workspace = makeKnowledgeFixtureWorkspace({
      bundles: [
        {
          name: "platform",
          documents: Object.fromEntries(
            Array.from({ length: 101 }, (_, index) => [
              `session-${index}.md`,
              knowledgeDocument("# Session\n"),
            ]),
          ),
        },
      ],
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          expect(maximum).toBe(100);
          for (const resultLimit of [1, maximum]) {
            const page = yield* run(resultLimit);
            if (page.outcome !== "ready") throw new Error("Expected a page");
            expect(page.page.count).toBe(101);
            expect(page.page.items).toHaveLength(resultLimit);
            expect(page.page.hasMore).toBe(true);
          }
          for (const resultLimit of [0, maximum + 1, 1.5]) {
            const result = yield* Effect.result(run(resultLimit));
            expect(Result.isFailure(result) && result.failure._tag).toBe("KnowledgeRequestInvalid");
          }
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
  });
});
