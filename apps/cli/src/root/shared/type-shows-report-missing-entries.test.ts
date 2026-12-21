import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import * as Schema from "effect/Schema";
import { LocalInspectionDocumentSchema } from "@agentxm/workspace-features/inspection";
import { handleExtensionShow } from "./extension-show.js";
import { authoringTypes } from "../../test-support/authoring-fixtures.js";
import { makeReadSpecWorkspace } from "../../test-support/read-harness.js";

describe("Unknown local extension", () => {
  for (const row of authoringTypes) {
    if (row.type === "pack") continue;
    const type = row.type;
    it.effect(type, () => {
      const workspace = makeReadSpecWorkspace();
      return workspace.provide(
        Effect.gen(function* () {
          const outcome = yield* handleExtensionShow({ type, name: "absent" });
          expect(outcome.exitCode).toBe(3);
          const document = Schema.decodeUnknownSync(LocalInspectionDocumentSchema)(
            workspace.rendererState.results[0]?.result,
          );
          expect(document.requests).toMatchObject([
            {
              input: "absent",
              resolution: "not-found",
              code: 3,
              subjectRefs: [],
              navigation: [`axm ${row.plural} list`],
            },
          ]);
          expect(document.items).toEqual([]);
        }).pipe(Effect.ensuring(Effect.sync(workspace.cleanup))),
      );
    });
  }
});
