import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { defineSpecification } from "@agentxm/specification-metadata";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import { creationFixture } from "../../test-support/create-requests.js";

export const specification = defineSpecification({
  requirement: "cli/skills/new/preview-is-pure",
  title: "Skill creation preview describes the scaffold without creating any state",
  statement:
    "When skill creation is previewed for an owner the workspace authors, it shall report the manifest, content, settings entry, and agent locations it would create with a previewed outcome and shall not change settings, the lockfile, authored source, canonical content, or agent projections; a previewed creation the workspace refuses shall likewise change nothing. An existing native entry without creation authority shall be refused before reporting readiness.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition", "authoring-and-creation"],
  methods: ["example"],
  boundary: "platform",
  boundaryRationale:
    "Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.",
  derivedFrom: ["cli/skills/new/scaffolds-for-every-configured-agent"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const SKILL = "review-helper";

describe("Skill creation preview purity", () => {
  const fixture = creationFixture("skill", SKILL);

  it.effect("a previewed creation changes no protected state", () =>
    Effect.gen(function* () {
      const { workspace, preview } = yield* fixture;
      const before = workspace.snapshot();

      const resolution = yield* preview();

      expect(deriveOperationOutcome(resolution)).toBe("previewed");
      expect(resolution.units).toEqual([
        expect.objectContaining({ label: `@acme/skills/${SKILL}`, state: "ready" }),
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
  it.effect("refuses an unowned native obstruction before reporting a ready preview", () =>
    Effect.gen(function* () {
      const { workspace, preview } = yield* fixture;
      workspace.write(`.claude/skills/${SKILL}/SKILL.md`, "Foreign instructions\n");
      const before = workspace.snapshot();
      const failure = yield* preview().pipe(Effect.flip);
      expect(failure).toMatchObject({
        _tag: "OperationRefused",
        diagnostic: { kind: "authoring-failed" },
        category: "validation",
      });
      expect(workspace.snapshot()).toEqual(before);
      expect(workspace.read(`.claude/skills/${SKILL}/SKILL.md`)).toBe("Foreign instructions\n");
    }),
  );
});
