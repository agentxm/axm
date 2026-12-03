import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { captureInstalledKnowledgeCorpus } from "./installed-corpus.js";
import { makeKnowledgeFixtureWorkspace } from "../testing.js";

describe("Installed Knowledge corpus selection", () => {
  it.effect("refuses a named bundle that is not installed", () => {
    const workspace = makeKnowledgeFixtureWorkspace({
      bundles: [{ name: "platform", documents: {} }],
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          const failure = yield* captureInstalledKnowledgeCorpus({ bundle: "absent" }).pipe(
            Effect.flip,
          );
          expect(failure).toMatchObject({
            _tag: "KnowledgeCorpusUnavailable",
            reason: "bundle-not-installed",
            bundle: "absent",
          });
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(workspace.cleanup)));
  });
});
