import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import * as Result from "effect/Result";
import { makeReadSpecWorkspace } from "../../test-support/read-harness.js";
import { handleList } from "./command.js";

describe("List filter validation", () => {
  it.effect.each([
    { deprecated: true, archived: false },
    { deprecated: false, archived: true },
  ])("does not perform remote assessment for conflicting filters: %j", (lifecycle) => {
    const workspace = makeReadSpecWorkspace();
    return workspace.withRegistry(
      Effect.gen(function* () {
        const result = yield* Effect.result(
          handleList({ types: [], outdated: true, ...lifecycle }),
        );
        expect(Result.isFailure(result) && result.failure).toMatchObject({ code: "usage" });
        expect(workspace.requests).toEqual([]);
        expect(workspace.rendererState.results).toEqual([]);
      }).pipe(Effect.ensuring(Effect.sync(workspace.cleanup))),
      () => ({ body: {} }),
    );
  });
});
