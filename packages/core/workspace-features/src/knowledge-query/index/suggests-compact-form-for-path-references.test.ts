import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { KnowledgeDiscovery } from "../index.js";
import { knowledgeDocument, makeKnowledgeFixtureWorkspace } from "../testing.js";

const withCorpus = () =>
  makeKnowledgeFixtureWorkspace({
    bundles: [
      {
        name: "platform",
        documents: { "guides/sessions.md": knowledgeDocument("# Sessions\n") },
      },
    ],
  });

const resolveIn = (input: string) => {
  const workspace = withCorpus();
  return workspace
    .provide(KnowledgeDiscovery.resolve({ input }))
    .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
};

describe("Path-style concept reference", () => {
  it.effect("names the installed concept's compact form without resolving it", () =>
    Effect.gen(function* () {
      const resolved = yield* resolveIn("@acme/knowledge/platform/guides/sessions");
      expect(resolved).toMatchObject({
        outcome: "not-found",
        document: { outcome: "not-found" },
        compactForm: "@acme/knowledge/platform#guides/sessions",
      });
    }),
  );

  it.effect("suggests nothing when no installed concept has that identity", () =>
    Effect.gen(function* () {
      const resolved = yield* resolveIn("@acme/knowledge/platform/guides/session");
      expect(resolved).toEqual({ outcome: "not-found", document: { outcome: "not-found" } });
    }),
  );
});
