/**
 * Configured-Pack recovery planning refuses to restore a Pack whose accepted
 * member has present content that differs from its accepted resolution, over
 * a real workspace with a `file://` Registry.
 */
import * as fs from "node:fs";
import * as nodePath from "node:path";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { withMcpInspectionReadView } from "@agentxm/workspace-kernel/projection";
import { StepFailureConversion } from "@agentxm/workspace-kernel/reconciliation";
import {
  DesiredStateReader,
  withWorkspaceObservationReadView,
} from "@agentxm/workspace-kernel/workspace-state";

import { fileRegistryPackagePath } from "../testing/install-world.js";
import {
  applySync,
  expectResolved,
  makeFileRegistry,
  makeSyncFixture,
  type FileRegistry,
  type SyncFixture,
} from "../testing/sync-fixture.js";
import { collectConfiguredPackRecovery } from "./configured-pack-recovery.js";

const PACK = "toolkit";

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** A workspace that configured, accepted and materialized a Pack of Registry skills. */
const acceptedPack = (members: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    const registry = makeFileRegistry();
    cleanups.push(registry.cleanup);
    for (const member of members) {
      registry.writeSkill(member, [{ version: "1.0.0", body: `The ${member} guidance.` }]);
    }
    registry.writePack(PACK, [
      {
        version: "1.0.0",
        dependencies: Object.fromEntries(
          members.map((member) => [`@acme/skills/${member}`, "^1.0.0"]),
        ),
      },
    ]);
    const workspace = makeSyncFixture({
      settings: {
        owner: "@acme",
        agents: ["claude-code"],
        sources: [registry.source],
        packs: { [PACK]: `@acme/packs/${PACK}` },
      },
    });
    cleanups.push(workspace.cleanup);
    const applied = expectResolved(yield* workspace.provide(applySync()));
    expect(deriveOperationOutcome(applied)).toBe("applied");
    return { registry, workspace };
  });

const packageRoot = (
  registry: FileRegistry,
  workspace: SyncFixture,
  type: "packs" | "skills",
  name: string,
) => nodePath.join(workspace.root, fileRegistryPackagePath(registry, type, name));

/** Plan recovery the way the sync preflight does, inside one observation read phase. */
const planRecovery = (workspace: SyncFixture) =>
  workspace.provide(
    withWorkspaceObservationReadView(
      withMcpInspectionReadView(
        Effect.gen(function* () {
          const graph = (yield* (yield* DesiredStateReader).evaluate()).graph;
          const adapter = yield* StepFailureConversion;
          const recovery = yield* collectConfiguredPackRecovery({
            selection: { target: Option.none(), types: [] },
            adapter,
            graph,
          });
          const step = recovery?.steps[0];
          return {
            readiness: step?.readiness,
            errorMessage: step?.readiness === "error" ? step.errorMessage : undefined,
          };
        }),
      ),
    ),
  );

describe("configured-Pack recovery planning", () => {
  it.effect("still refuses a member whose present content differs from its acceptance", () =>
    Effect.gen(function* () {
      const { registry, workspace } = yield* acceptedPack(["fresh"]);
      fs.rmSync(packageRoot(registry, workspace, "packs", PACK), { recursive: true });
      fs.writeFileSync(
        nodePath.join(packageRoot(registry, workspace, "skills", "fresh"), "drift.txt"),
        "Local drift.\n",
      );

      const planned = yield* planRecovery(workspace);

      expect(planned.readiness).toBe("error");
      expect(planned.errorMessage).toContain("skill fresh: present package content differs");
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
