import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { resolveKnowledgeConcept } from "../knowledge-graph.js";
import {
  captureFixtureSnapshot,
  knowledgeDocument,
  makeKnowledgeFixtureWorkspace,
} from "../testing.js";

describe("Exact reference resolution", () => {
  for (const reference of [
    "@acme/knowledge/platform#auth/session",
    "https://agentxm.ai/@acme/knowledge/platform/concepts/auth/session",
  ])
    it.effect(reference, () => {
      const workspace = makeKnowledgeFixtureWorkspace({
        bundles: [
          { name: "platform", documents: { "auth/session.md": knowledgeDocument("# Session\n") } },
        ],
      });
      return Effect.gen(function* () {
        const snapshot = yield* captureFixtureSnapshot(workspace);
        const resolved = resolveKnowledgeConcept(snapshot, reference);
        expect(resolved).toMatchObject({
          outcome: "resolved",
          candidate: {
            reason: "exact-reference",
            ref: {
              bundle: "@acme/knowledge/platform",
              conceptId: "auth/session",
              bundleVersion: "1.0.0",
            },
          },
        });
        expect(
          resolved.outcome === "resolved" ? resolved.candidate.ref.contentRevision : undefined,
        ).toMatch(/^sha256:[0-9a-f]{64}$/u);
      }).pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
    });
});
