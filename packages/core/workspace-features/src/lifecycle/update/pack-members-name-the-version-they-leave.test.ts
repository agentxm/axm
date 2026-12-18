import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { nestedMembers } from "@agentxm/workspace-kernel/operations";

import { applyInstall, installRequest, makeInstallWorld } from "../../testing/install-world.js";
import { expectResolved, previewUpdate, targetedUpdateRequest } from "./test-helpers.js";

// Evidence for the version transition a Pack update preview reports for each
// member it advances (operation-review-reports-proposals.spec.ts).
it.effect("a Pack update preview names the version each advancing member leaves", () => {
  const { workspace, registry, cleanup } = makeInstallWorld();
  registry.writeSkill("member", [{ version: "1.0.0", body: "Member guidance." }]);
  registry.writeSkill("fresh", [{ version: "1.0.0", body: "Fresh guidance." }]);
  registry.writePack("toolkit", [
    { version: "1.0.0", dependencies: { "@acme/skills/member": "^1.0.0" } },
  ]);
  return workspace
    .provide(
      Effect.gen(function* () {
        yield* applyInstall(
          installRequest({
            type: "pack",
            subject: { kind: "source", source: "@acme/packs/toolkit" },
          }),
        );
        registry.writeSkill("member", [
          { version: "1.0.0", body: "Member guidance." },
          { version: "1.1.0", body: "Newer member guidance." },
        ]);
        registry.writePack("toolkit", [
          { version: "1.0.0", dependencies: { "@acme/skills/member": "^1.0.0" } },
          {
            version: "1.1.0",
            dependencies: { "@acme/skills/member": "^1.1.0", "@acme/skills/fresh": "^1.0.0" },
          },
        ]);
        const preview = expectResolved(
          yield* previewUpdate(targetedUpdateRequest({ source: "@acme/packs/toolkit" })),
        );
        const pack = preview.units.find((unit) => unit.artifact?.members !== undefined);
        expect(pack?.artifact, JSON.stringify(preview)).toMatchObject({
          version: "1.1.0",
          previousVersion: "1.0.0",
        });
        const members = new Map(
          (pack === undefined ? [] : nestedMembers(pack)).map((member) => [
            member.label,
            member.artifact,
          ]),
        );
        expect(members.get("skills/member")).toMatchObject({
          change: "updated",
          version: "1.1.0",
          previousVersion: "1.0.0",
        });
        // A member the Pack adds has no version to leave, and no row claims a
        // file count its planner never measured.
        const fresh = members.get("skills/fresh");
        expect(fresh).toMatchObject({ change: "created", version: "1.0.0" });
        expect(fresh).not.toHaveProperty("previousVersion");
        expect(fresh).not.toHaveProperty("fileCount");
      }),
    )
    .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
});
