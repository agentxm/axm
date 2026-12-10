import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as nodePath from "node:path";
import { FileSystemRecorder } from "@agentxm/test-support";
import { DesiredStateReader, workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import { recordingAuthoringWorkspaceLayer } from "../test-support/recording-authoring-workspace.js";
import { afterEach } from "vitest";
import { makePackWorkspace } from "../test-support/pack-membership.js";
import { applyExecution, authoringWorkspaceLayer } from "../test-support/authoring-workspace.js";
import { ChangePackMembership } from "./change-pack-membership.js";

describe("pack membership candidate freshness", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect.each(["add", "remove"] as const)(
    "shares the Pack document with its desired graph during %s and refuses an edited candidate",
    (change) => {
      const { created, seed } = makePackWorkspace({
        pack: "toolkit",
        members: [{ type: "skill", name: "member-a", version: "1.0.0", source: "workspace" }],
      });
      cleanups.push(created.cleanup);
      const pack = "packs/toolkit/pack.json";
      const file = nodePath.join(created.root, pack);
      return Effect.gen(function* () {
        yield* seed;
        if (change === "remove") {
          const json: unknown = JSON.parse(created.read(pack) ?? "");
          if (typeof json !== "object" || json === null)
            return expect.unreachable("Invalid Pack fixture");
          created.write(
            pack,
            JSON.stringify({ ...json, dependencies: { "@acme/skills/member-a": ">=1.0.0" } }),
          );
        }
        const recorder = yield* FileSystemRecorder;
        recorder.reset();
        const prepared = yield* workspaceQuery(
          Effect.gen(function* () {
            const graph = yield* (yield* DesiredStateReader).graph();
            expect(
              graph.nodes.some((node) => node.type === "pack" && node.name === "toolkit"),
            ).toBe(true);
            expect(recorder.contentReads(file)).toBe(1);
            return yield* ChangePackMembership.prepare({
              change,
              pack: "toolkit",
              selector: "@acme/skills/member-a",
            });
          }),
        );
        if (prepared._tag === "NoChange") return expect.unreachable("Expected a membership change");
        // The graph, editor and sealed plan refer to one observed manifest.
        expect(recorder.contentReads(file)).toBe(1);
        const changed = `${created.read(pack)}
`;
        created.write(pack, changed);
        recorder.reset();
        const refused = yield* ChangePackMembership.previewOrApply(prepared, applyExecution);
        expect(refused.blocking?.class).toBe("stale-candidate");
        expect(recorder.contentReads(file)).toBe(1);
        expect(created.read(pack)).toBe(changed);
      }).pipe(Effect.provide(recordingAuthoringWorkspaceLayer(created)));
    },
  );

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
