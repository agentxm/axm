import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import {
  applyExecution,
  authoringWorkspaceLayer,
  type AuthoringWorkspace,
} from "../test-support/authoring-workspace.js";
import { SPEC_REGISTRY_SOURCE } from "../test-support/accepted-resolutions.js";
import { makePackWorkspace } from "../test-support/pack-membership.js";
import { ChangePackMembership } from "./change-pack-membership.js";

describe("Removing dependencies from an authored pack", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const membership = (created: AuthoringWorkspace, change: "add" | "remove", selector: string) =>
    Effect.gen(function* () {
      const candidate = yield* ChangePackMembership.prepare({
        change,
        pack: "toolkit",
        selector,
      });
      if (candidate._tag === "NoChange") throw new Error("Expected a membership change");
      return yield* ChangePackMembership.previewOrApply(candidate, applyExecution);
    }).pipe(Effect.provide(authoringWorkspaceLayer(created)));

  /** A pack recording two acquired Registry skills. */
  const packWithTwoMembers = () =>
    Effect.gen(function* () {
      const { created, seed } = makePackWorkspace({
        agents: ["claude-code"],
        pack: "toolkit",
        members: [
          { type: "skill", name: "review", version: "1.2.3", source: "registry" },
          { type: "skill", name: "test-helper", version: "1.2.3", source: "registry" },
        ],
      });
      cleanups.push(created.cleanup);
      yield* seed;
      for (const name of ["review", "test-helper"]) {
        yield* membership(created, "add", `@acme/skills/${name}`);
      }
      return created;
    });

  for (const selector of ["@acme/skills/review", "@acme/skills/*"])
    it.effect(`removes the entries matching ${selector}`, () =>
      Effect.gen(function* () {
        const created = yield* packWithTwoMembers();
        const acquiredBefore = created.snapshot("agent_extensions");
        const settingsBefore = created.read("axm.json");
        const lockBefore = created.lockfileText();

        const resolution = yield* membership(created, "remove", selector);

        expect(deriveOperationOutcome(resolution)).toBe("applied");
        const manifest: unknown = JSON.parse(created.read("packs/toolkit/pack.json") ?? "null");
        expect(manifest).toEqual(
          expect.objectContaining({
            dependencies: selector.endsWith("*") ? {} : { "@acme/skills/test-helper": ">=1.2.3" },
          }),
        );
        expect(JSON.stringify(manifest)).not.toContain('"@acme/skills/review"');
        expect(created.snapshot("agent_extensions")).toEqual(acquiredBefore);
        expect(created.read("axm.json")).toBe(settingsBefore);
        expect(created.lockfileText()).toBe(lockBefore);
      }),
    );

  // Both refusals leave the workspace as it was, so one world settles each in turn:
  // an unmatched selector first, then the same pack once it is externally sourced.
  it.effect("refuses an unmatched selector or an external pack without changing content", () =>
    Effect.gen(function* () {
      const created = yield* packWithTwoMembers();
      const refuses = (selector: string, tag: string) =>
        Effect.gen(function* () {
          const before = created.snapshot();

          const failure = yield* membership(created, "remove", selector).pipe(Effect.flip);

          expect(failure, selector).toMatchObject({ _tag: tag });
          expect(created.snapshot(), selector).toEqual(before);
        });

      yield* refuses("@acme/skills/missing", "PackMemberNotDeclared");
      created.writeSettings({
        owner: "@acme",
        agents: ["claude-code"],
        sources: [SPEC_REGISTRY_SOURCE],
        skills: {
          review: "@acme/skills/review",
          "test-helper": "@acme/skills/test-helper",
        },
        packs: { toolkit: "@acme/packs/toolkit" },
      });
      yield* refuses("@acme/skills/review", "PackNotAuthored");
    }),
  );
});
