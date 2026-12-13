import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { defineSpecification } from "@agentxm/specification-metadata";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import { creationFixture } from "../../test-support/create-requests.js";

export const specification = defineSpecification({
  requirement: "cli/knowledge/new/preview-is-pure",
  title: "Knowledge bundle creation preview describes the scaffold without creating any state",
  statement:
    "When knowledge bundle creation is previewed, it shall report the manifest, bundle index, and settings entry it would create with a previewed outcome and shall not change settings, the lockfile, authored source, or canonical content; a previewed creation refused because the name is already authored shall likewise change nothing.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition", "authoring-and-creation"],
  methods: ["example"],
  boundary: "platform",
  boundaryRationale:
    "Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.",
  derivedFrom: ["cli/knowledge/new/creates-enabled-workspace-content"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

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
