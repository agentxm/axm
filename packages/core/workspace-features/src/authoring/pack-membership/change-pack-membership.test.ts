import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";
import { makePackWorkspace } from "../test-support/pack-membership.js";
import { applyExecution, authoringWorkspaceLayer } from "../test-support/authoring-workspace.js";
import { ChangePackMembership } from "./change-pack-membership.js";

describe("pack membership candidate freshness", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("refuses a candidate whose pack manifest changed after preparation", () => {
    const { created, seed } = makePackWorkspace({
      pack: "toolkit",
      members: [{ type: "skill", name: "member-a", version: "1.0.0", source: "workspace" }],
    });
    cleanups.push(created.cleanup);
    return Effect.gen(function* () {
      yield* seed;
      const candidate = yield* ChangePackMembership.prepare({
        change: "add",
        pack: "toolkit",
        selector: "@acme/skills/member-a",
      });
      if (candidate._tag === "NoChange") throw new Error("Expected a change");
      const edited = `${created.read("packs/toolkit/pack.json") ?? ""}\n`;
      created.write("packs/toolkit/pack.json", edited);

      const applied = yield* ChangePackMembership.previewOrApply(candidate, applyExecution);

      expect(applied.blocking?.class).toBe("stale-candidate");
      expect(created.read("packs/toolkit/pack.json")).toBe(edited);
    }).pipe(Effect.provide(authoringWorkspaceLayer(created)));
  });

  it.effect("raises the recorded lower bound when a bumped member is added again", () => {
    const { created, seed } = makePackWorkspace({
      pack: "toolkit",
      members: [{ type: "skill", name: "member-a", version: "1.0.0", source: "workspace" }],
    });
    cleanups.push(created.cleanup);
    const add = Effect.gen(function* () {
      const candidate = yield* ChangePackMembership.prepare({
        change: "add",
        pack: "toolkit",
        selector: "@acme/skills/member-a",
      });
      if (candidate._tag === "NoChange") throw new Error("Expected a change");
      return yield* ChangePackMembership.previewOrApply(candidate, applyExecution);
    });
    return Effect.gen(function* () {
      yield* seed;
      yield* add;
      const manifest = created.read("skills/member-a/skill.json") ?? "";
      created.write(
        "skills/member-a/skill.json",
        manifest.replace('"version": "1.0.0"', '"version": "2.0.0"'),
      );

      yield* add;

      expect(JSON.parse(created.read("packs/toolkit/pack.json") ?? "null")).toMatchObject({
        dependencies: { "@acme/skills/member-a": ">=2.0.0" },
      });
    }).pipe(Effect.provide(authoringWorkspaceLayer(created)));
  });
});
