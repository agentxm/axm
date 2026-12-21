import * as fs from "node:fs";
import * as nodePath from "node:path";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";

import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";

import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
  type InstallWorld,
} from "../../testing/install-world.js";
import { configuredUpdateRequest, targetedUpdateRequest } from "./test-helpers.js";
import { UpdateExtensions, type UpdateRequest } from "./update-extensions.js";

const ACCEPTED = [{ version: "1.0.0", body: "Accepted guidance." }];
const MEMBERS = { "@acme/skills/review": "^1.0.0", "@acme/rules/policy": "^1.0.0" };

/** One selection read of an identity's metadata. */
const SELECTED = 1;
/** The one selection read, then the exact admission of an instruction contributor planning inspects. */
const SELECTED_AND_ADMITTED = 2;

const install = (type: "skill" | "rule" | "knowledge" | "pack", source: string) =>
  applyInstallAcceptingExecutionChanges(
    installRequest({ type, subject: { kind: "source", source } }),
  );

/** Direct declarations of three kinds beside the Pack toolkit, whose skill is also declared directly. */
const installedWorkspace = (world: InstallWorld) =>
  Effect.gen(function* () {
    fs.mkdirSync(nodePath.join(world.workspace.root, ".git"));
    world.registry.writeSkill("review", ACCEPTED);
    world.registry.writeSkill("release-notes", ACCEPTED);
    world.registry.writeRule("policy", ACCEPTED);
    world.registry.writeRule("naming", ACCEPTED);
    world.registry.writeKnowledge("handbook", ACCEPTED);
    world.registry.writeKnowledge("glossary", ACCEPTED);
    world.registry.writePack("toolkit", [{ version: "1.0.0", dependencies: MEMBERS }]);
    yield* install("pack", "@acme/packs/toolkit");
    yield* install("skill", "@acme/skills/review");
    yield* install("skill", "@acme/skills/release-notes");
    yield* install("rule", "@acme/rules/naming");
    yield* install("knowledge", "@acme/knowledge/handbook");
  });

/** How often planning read each published identity's metadata document, and whether it probed. */
const planningReads = (world: InstallWorld, request: UpdateRequest) =>
  Effect.gen(function* () {
    const recorder = yield* FileSystemRecorder;
    const published = nodePath.join(world.registry.root, "extensions");
    recorder.reset();
    const candidate = yield* UpdateExtensions.prepare(request);
    if (candidate.outcome !== "planned") throw new Error(candidate.outcome);
    const planning = recorder.calls();
    const reads: Record<string, number> = {};
    for (const call of planning) {
      if (call.method !== "readFile" || nodePath.basename(call.path) !== "index.json") continue;
      const identity = nodePath.relative(published, nodePath.dirname(call.path));
      if (identity.startsWith("..")) continue;
      reads[identity] = (reads[identity] ?? 0) + 1;
    }
    const { operationResult } = yield* UpdateExtensions.previewOrApply(
      candidate,
      preapprovedPlanExecution,
    );
    return {
      probed: planning.some(
        (call) =>
          call.method === "writeFile" &&
          nodePath.basename(call.path).startsWith(".axm-instructions-symlink-probe-"),
      ),
      reads,
      outcome: deriveOperationOutcome(operationResult),
    };
  });

const PACK_READS = {
  "@acme/packs/toolkit": SELECTED,
  "@acme/skills/review": SELECTED,
  "@acme/rules/policy": SELECTED_AND_ADMITTED,
  "@acme/knowledge/glossary": SELECTED_AND_ADMITTED,
};

it.effect.each([
  {
    route: "a whole-workspace update",
    request: configuredUpdateRequest({}),
    reads: {
      ...PACK_READS,
      "@acme/skills/release-notes": SELECTED,
      "@acme/rules/naming": SELECTED,
      "@acme/knowledge/handbook": SELECTED,
    },
  },
  // Selects everything before the probe, so it guards the route and does not depend on the probe.
  {
    route: "an update that names the Pack",
    request: targetedUpdateRequest({ source: "@acme/packs/toolkit" }),
    reads: PACK_READS,
  },
])(
  "$route selects from one metadata read of each identity when a Pack gains an instruction member",
  ({ request, reads }) => {
    const world = makeInstallWorld({
      settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
    });
    return world.workspace
      .provide(
        Effect.gen(function* () {
          yield* installedWorkspace(world);
          world.registry.writePack("toolkit", [
            { version: "1.0.0", dependencies: MEMBERS },
            {
              version: "1.1.0",
              dependencies: { ...MEMBERS, "@acme/knowledge/glossary": "^1.0.0" },
            },
          ]);
          expect(yield* planningReads(world, request)).toEqual({
            probed: true,
            reads,
            outcome: "applied",
          });
        }),
      )
      .pipe(
        Effect.scoped,
        // The recording filesystem replaces the platform one beneath every fixture layer.
        Effect.provide(
          Layer.merge(NodeServices.layer, layerRecordingFileSystem(NodeServices.layer)),
        ),
        Effect.ensuring(Effect.sync(world.cleanup)),
      );
  },
  { timeout: 60_000 }, // Installs a Pack and four direct entries, then plans and applies one update.
);
