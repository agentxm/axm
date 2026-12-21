import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { defineSpecification } from "@agentxm/specification-metadata";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import { creationFixture } from "../../test-support/create-requests.js";

export const specification = defineSpecification({
  requirement: "cli/mcps/new/preview-is-pure",
  title: "New MCP server preview describes the scaffold without changing any state",
  statement:
    "When mcps new runs in preview mode for a name that is not yet authored, it shall report the inactive extension and settings it would create with a previewed outcome and shall not change settings, the authored source root, or agent MCP configuration.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition", "authoring-and-creation"],
  methods: ["example"],
  boundary: "platform",
  boundaryRationale:
    "Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write — settings, authored root, and agent MCP config — that could have happened.",
  derivedFrom: ["packages/core/workspace-features/src/authoring/create/scaffolds/mcp-server.ts"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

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
