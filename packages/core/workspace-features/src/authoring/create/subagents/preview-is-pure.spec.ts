import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { defineSpecification } from "@agentxm/specification-metadata";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import { creationFixture } from "../../test-support/create-requests.js";

export const specification = defineSpecification({
  requirement: "cli/subagents/new/preview-is-pure",
  title: "Subagent creation preview describes the scaffold without creating any state",
  statement:
    "When subagent creation is previewed for an owner the workspace authors, it shall report the manifest, content, and settings entry it would create with a previewed outcome and shall not change settings, the lockfile, authored source, canonical content, or agent projections; a previewed creation the workspace refuses shall likewise change nothing.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition", "authoring-and-creation"],
  methods: ["example"],
  boundary: "platform",
  boundaryRationale:
    "Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.",
  derivedFrom: ["cli/subagents/new/scaffolds-for-every-configured-agent"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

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
