import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import {
  applyExecution,
  authoringWorkspaceEnvironment,
  authoringWorkspaceLayer,
  previewExecution,
  type AuthoringWorkspace,
} from "../test-support/authoring-workspace.js";
import { makePackWorkspace } from "../test-support/pack-membership.js";
import { ChangePackMembership } from "../index.js";

describe("Pack remove preview purity", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  /** A workspace whose authored pack already records one acquired Registry skill. */
  const packWithMember = () =>
    Effect.gen(function* () {
      const { created, seed } = makePackWorkspace({
        pack: "toolkit",
        members: [{ type: "skill", name: "member-skill", version: "1.0.0", source: "registry" }],
      });
      cleanups.push(created.cleanup);
      yield* seed;
      yield* Effect.gen(function* () {
        const candidate = yield* ChangePackMembership.prepare({
          change: "add",
          pack: "toolkit",
          selector: "@acme/skills/member-skill",
        });
        if (candidate._tag === "NoChange") throw new Error("Expected a membership change");
        return yield* ChangePackMembership.previewOrApply(candidate, applyExecution);
      }).pipe(Effect.provide(authoringWorkspaceLayer(created)));
      expect(created.read("packs/toolkit/pack.json")).toContain("@acme/skills/member-skill");
      return created;
    });

  const previewRemoval = (created: AuthoringWorkspace, selector: string) => {
    const environment = authoringWorkspaceEnvironment(created);
    return {
      environment,
      run: Effect.gen(function* () {
        const candidate = yield* ChangePackMembership.prepare({
          change: "remove",
          pack: "toolkit",
          selector,
        });
        if (candidate._tag === "NoChange") throw new Error("Expected a membership change");
        return yield* ChangePackMembership.previewOrApply(candidate, previewExecution);
      }).pipe(Effect.provide(environment.layer)),
    };
  };

  it.effect("a previewed remove of a recorded member changes no protected state", () =>
    Effect.gen(function* () {
      const created = yield* packWithMember();
      const before = created.snapshot();
      const { environment, run } = previewRemoval(created, "@acme/skills/member-skill");

      const resolution = yield* run;

      expect(deriveOperationOutcome(resolution)).toBe("previewed");
      expect(resolution.units).toMatchObject([
        {
          state: "ready",
          artifact: {
            packMembership: {
              pack: "@acme/packs/toolkit",
              members: [{ member: "@acme/skills/member-skill", before: ">=1.0.0", after: null }],
            },
          },
        },
      ]);
      expect(created.snapshot()).toEqual(before);
      expect(environment.interaction.confirmApplyChangesCalls).toEqual([]);
    }),
  );
});
