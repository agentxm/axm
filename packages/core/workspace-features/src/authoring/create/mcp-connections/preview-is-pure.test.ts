import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import { creationFixture } from "../../test-support/create-requests.js";

describe("New MCP server preview purity", () => {
  const fixture = creationFixture("mcp-server", "context");

  it.effect("a previewed scaffold changes no protected state", () =>
    Effect.gen(function* () {
      const { workspace, preview, interaction } = yield* fixture;
      const before = workspace.snapshot();

      const resolution = yield* preview();

      expect(deriveOperationOutcome(resolution)).toBe("previewed");
      expect(resolution.units).toEqual([
        expect.objectContaining({ label: "@acme/mcps/context", state: "ready" }),
      ]);
      expect(workspace.snapshot()).toEqual(before);
      expect(
        resolution.units.flatMap(
          (unit) => unit.artifact?.targets?.map((target) => target.path) ?? [],
        ),
      ).toEqual(["mcps/context/mcp.json", "axm.json"]);
      expect(interaction.confirmApplyChangesCalls).toEqual([]);
    }),
  );

  it.effect(
    "a previewed scaffold under a foreign owner reports the conflict and changes nothing",
    () =>
      Effect.gen(function* () {
        const { workspace, preview, interaction } = yield* fixture;
        const before = workspace.snapshot();

        const failure = yield* preview("@other").pipe(Effect.flip);

        expect(failure).toMatchObject({
          _tag: "AuthoringOwnerMismatch",
          requested: "@other",
          configured: "@acme",
        });
        expect(workspace.snapshot()).toEqual(before);
        expect(interaction.confirmApplyChangesCalls).toEqual([]);
      }),
  );
});
