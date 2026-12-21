import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import { creationFixture } from "../../test-support/create-requests.js";

const SUBAGENT = "reviewer";

describe("Subagent creation preview purity", () => {
  const fixture = creationFixture("subagent", SUBAGENT);

  it.effect("a previewed creation changes no protected state", () =>
    Effect.gen(function* () {
      const { workspace, preview } = yield* fixture;
      const before = workspace.snapshot();

      const resolution = yield* preview();

      expect(deriveOperationOutcome(resolution)).toBe("previewed");
      expect(resolution.units).toEqual([
        expect.objectContaining({ label: `@acme/subagents/${SUBAGENT}`, state: "ready" }),
      ]);
      expect(workspace.snapshot()).toEqual(before);
    }),
  );

  it.effect("a previewed creation the workspace refuses changes nothing", () =>
    Effect.gen(function* () {
      const { workspace, preview } = yield* fixture;
      const before = workspace.snapshot();

      const failure = yield* preview("@other").pipe(Effect.flip);

      expect(failure).toMatchObject({
        _tag: "AuthoringOwnerMismatch",
        requested: "@other",
        configured: "@acme",
      });
      expect(workspace.snapshot()).toEqual(before);
    }),
  );
});
