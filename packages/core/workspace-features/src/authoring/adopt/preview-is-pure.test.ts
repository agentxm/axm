import { seedAcceptedRegistryResolution } from "../test-support/accepted-resolutions.js";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import {
  authoringWorkspaceEnvironment,
  makeAuthoringWorkspace,
  previewExecution,
  type AuthoringWorkspace,
} from "../test-support/authoring-workspace.js";
import { authoringTypeFor, writeAuthoringPackage } from "../test-support/authoring-packages.js";
import { AdoptExtension } from "./adopt-extension.js";

describe("Adopt preview purity", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  /** A canonical package the workspace acquired and nothing configures yet. */
  const adoptableWorkspace = () => {
    const created = makeAuthoringWorkspace({ owner: "@acme", agents: [] });
    cleanups.push(created.cleanup);
    writeAuthoringPackage(created.root, authoringTypeFor("skill"), "review", {
      parent: "agent_extensions/registry.example.com/@acme/skills",
    });
    return { created, before: created.snapshot() };
  };

  const previewAdoption = (target: AuthoringWorkspace, fqn: string) => {
    const environment = authoringWorkspaceEnvironment(target);
    return {
      environment,
      run: Effect.gen(function* () {
        const candidate = yield* AdoptExtension.prepare({ fqn });
        return yield* AdoptExtension.previewOrApply(candidate, previewExecution);
      }).pipe(Effect.provide(environment.layer)),
    };
  };

  it.effect("a previewed adoption changes no protected state", () =>
    Effect.gen(function* () {
      const { created } = adoptableWorkspace();
      yield* seedAcceptedRegistryResolution({
        type: "skill",
        owner: "@acme",
        name: "review",
        version: "1.2.3",
      }).pipe(Effect.provide(authoringWorkspaceEnvironment(created).layer));
      const before = created.snapshot();
      const { environment, run } = previewAdoption(created, "@acme/skills/review");

      const resolution = yield* run;

      expect(deriveOperationOutcome(resolution)).toBe("previewed");
      expect(resolution.units).toEqual([
        expect.objectContaining({ label: "Adopt @acme/skills/review", state: "ready" }),
      ]);
      expect(created.snapshot()).toEqual(before);
      expect(created.exists("skills/review")).toBe(false);
      expect(
        created.exists("agent_extensions/registry.example.com/@acme/skills/review/skill.json"),
      ).toBe(true);
      expect(environment.interaction.confirmApplyChangesCalls).toEqual([]);
    }),
  );

  it.effect("a previewed in-place adoption changes no protected state", () =>
    Effect.gen(function* () {
      const created = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
      cleanups.push(created.cleanup);
      writeAuthoringPackage(created.root, authoringTypeFor("skill"), "review", {
        parent: "skills",
      });
      const before = created.snapshot();
      const { environment, run } = previewAdoption(created, "@acme/skills/review");

      const resolution = yield* run;

      expect(deriveOperationOutcome(resolution)).toBe("previewed");
      expect(resolution.units).toEqual([
        expect.objectContaining({ label: "Adopt @acme/skills/review", state: "ready" }),
      ]);
      expect(created.snapshot()).toEqual(before);
      expect(created.exists(".claude/skills/review")).toBe(false);
      expect(environment.interaction.confirmApplyChangesCalls).toEqual([]);
    }),
  );

  it.effect(
    "a previewed adoption under a foreign owner reports the conflict and changes nothing",
    () =>
      Effect.gen(function* () {
        const { created, before } = adoptableWorkspace();
        const { environment, run } = previewAdoption(created, "@other/skills/review");

        const failure = yield* run.pipe(Effect.flip);

        expect(failure).toMatchObject({
          _tag: "AuthoringOwnerMismatch",
          requested: "@other",
          configured: "@acme",
        });
        expect(created.snapshot()).toEqual(before);
        expect(environment.interaction.confirmApplyChangesCalls).toEqual([]);
      }),
  );
});
