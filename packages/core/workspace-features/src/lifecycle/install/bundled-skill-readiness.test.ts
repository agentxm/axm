import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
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
