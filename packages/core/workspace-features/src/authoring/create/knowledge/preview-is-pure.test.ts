import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import { creationFixture } from "../../test-support/create-requests.js";

const BUNDLE = "platform";

describe("Knowledge bundle creation preview purity", () => {
  const fixture = creationFixture("knowledge", BUNDLE);

  it.effect("a previewed creation changes no protected state", () =>
    Effect.gen(function* () {
      const { workspace, preview } = yield* fixture;
      const before = workspace.snapshot();

      const resolution = yield* preview();

      expect(deriveOperationOutcome(resolution)).toBe("previewed");
      expect(resolution.units).toEqual([
        expect.objectContaining({ label: `@acme/knowledge/${BUNDLE}`, state: "ready" }),
      ]);
      expect(workspace.snapshot()).toEqual(before);
    }),
  );

  it.effect("a previewed creation of an already-authored bundle changes nothing", () =>
    Effect.gen(function* () {
      const { workspace, preview, apply } = yield* fixture;
      yield* apply;
      const before = workspace.snapshot();

      const failure = yield* preview().pipe(Effect.flip);

      expect(failure).toMatchObject({ _tag: "CreateNameConfigured", name: BUNDLE });
      expect(workspace.snapshot()).toEqual(before);
    }),
  );
});
