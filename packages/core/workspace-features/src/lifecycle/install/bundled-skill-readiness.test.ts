import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import { workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { planBundledAxmSkillInstall } from "@agentxm/extension-kinds/skills";
import { OperationRefused, StepFailure } from "@agentxm/workspace-kernel/operations";

import { makeLifecycleFixture } from "../testing.js";

// Catalog agents whose primary project Skill location is `.agents/skills`.
const SHARED_AGENTS = ["codex", "gemini-cli", "zed"];

describe("Bundled AXM skill readiness", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "bundled readiness and placement consumers share native inspection and detect a later ownership conflict",
    () => {
      const workspace = makeLifecycleFixture({ settings: { agents: SHARED_AGENTS } });
      cleanups.push(workspace.cleanup);
      const native = nodePath.join(workspace.root, ".agents/skills/axm");
      return workspace
        .provide(
          Effect.gen(function* () {
            const recorder = yield* FileSystemRecorder;
            const pair = workspaceQuery(
              Effect.all([planBundledAxmSkillInstall, planBundledAxmSkillInstall], {
                concurrency: 2,
              }),
            );
            recorder.reset();
            const planned = yield* planBundledAxmSkillInstall;
            const oneConsumer = recorder.counts(native);
            expect(planned.jobs[0]?.steps[0]?.readiness).toBe("ready");
            expect(Object.values(oneConsumer).some((count) => count > 0)).toBe(true);
            recorder.reset();
            const [first, second] = yield* pair;
            expect(first.jobs[0]?.steps[0]?.artifact).toEqual(second.jobs[0]?.steps[0]?.artifact);
            expect(first.jobs[0]?.steps[0]?.readiness).toBe("ready");
            expect(second.jobs[0]?.steps[0]?.readiness).toBe("ready");
            expect(recorder.counts(native)).toEqual(oneConsumer);
            fs.mkdirSync(native, { recursive: true });
            fs.writeFileSync(nodePath.join(native, "SKILL.md"), "# preserve this file\n");
            recorder.reset();
            const conflicting = yield* pair;
            for (const plan of conflicting)
              expect(plan.jobs[0]?.steps[0]).toMatchObject({
                readiness: "error",
                errorMessage: expect.stringContaining("Preserved unowned skill artifact"),
              });
            const changed = recorder.counts(native);
            recorder.reset();
            yield* planBundledAxmSkillInstall;
            expect(recorder.counts(native)).toEqual(changed);
            expect(Object.values(changed).some((count) => count > 0)).toBe(true);
            expect(fs.readFileSync(nodePath.join(native, "SKILL.md"), "utf8")).toBe(
              "# preserve this file\n",
            );
          }),
        )
        .pipe(
          Effect.provide(
            Layer.merge(NodeServices.layer, layerRecordingFileSystem(NodeFileSystem.layer)),
          ),
        );
    },
  );

  it.effect("refuses at install an unowned artifact that appeared after planning", () =>
    Effect.gen(function* () {
      const workspace = makeLifecycleFixture({ settings: { agents: SHARED_AGENTS } });
      cleanups.push(workspace.cleanup);
      const plan = yield* workspace.provide(planBundledAxmSkillInstall);
      const step = plan.jobs[0]?.steps[0];
      if (step?.readiness !== "ready") throw new Error("Expected a ready bundled install step");

      fs.mkdirSync(nodePath.join(workspace.root, ".agents/skills/axm"), { recursive: true });
      fs.writeFileSync(nodePath.join(workspace.root, ".agents/skills/axm/SKILL.md"), "# mine\n");
      const failure = yield* workspace.provide(step.run).pipe(Effect.flip);

      // The install's own readiness observes the live directory, not the plan's.
      expect(failure).toBeInstanceOf(StepFailure);
      const refusal = failure instanceof StepFailure ? failure.cause : undefined;
      expect(refusal).toBeInstanceOf(OperationRefused);
      expect(refusal).toMatchObject({
        category: "conflict",
        detail: expect.stringContaining(
          `Preserved unowned skill artifact at ${nodePath.join(workspace.root, ".agents/skills/axm")}`,
        ),
      });
      expect(workspace.readFile(".agents/skills/axm/SKILL.md")).toBe("# mine\n");
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
