import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";

import { KnowledgeDiscovery } from "../knowledge-discovery.js";
import { knowledgeDocument, makeKnowledgeFixtureWorkspace } from "../testing.js";

const reference = "@acme/knowledge/platform#sessions";

const withCorpus = () =>
  makeKnowledgeFixtureWorkspace({
    bundles: [{ name: "platform", documents: { "session.md": knowledgeDocument("# Sessions\n") } }],
  });

describe("Missing exact concept", () => {
  it.effect("get", () => {
    const workspace = withCorpus();
    return workspace
      .provide(
        Effect.gen(function* () {
          const result = yield* Effect.result(KnowledgeDiscovery.get({ reference }));
          expect(Result.isFailure(result) && result.failure._tag).toBe("KnowledgeConceptNotFound");
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
  });

  it.effect("related", () => {
    const workspace = withCorpus();
    return workspace
      .provide(
        Effect.gen(function* () {
          const result = yield* Effect.result(KnowledgeDiscovery.related({ reference }));
          expect(Result.isFailure(result) && result.failure._tag).toBe("KnowledgeConceptNotFound");
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
  });

  it.effect("resolve", () => {
    const workspace = withCorpus();
    return workspace
      .provide(
        Effect.gen(function* () {
          const resolved = yield* KnowledgeDiscovery.resolve({ input: reference, fuzzy: true });
          expect(resolved).toMatchObject({
            outcome: "not-found",
            document: { outcome: "not-found" },
          });
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
  });
});
