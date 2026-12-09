/**
 * The recheck an update repeats under the workspace lock: an entry it settled
 * stays settled only against the accepted identity it was observed with.
 */
import * as fs from "node:fs";
import * as nodePath from "node:path";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import {
  observeSettledInstalls,
  settledInstallsStillCurrent,
} from "@agentxm/workspace-kernel/reconciliation";
import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { applyUpdateAcceptingExecutionChanges, configuredUpdateRequest } from "./test-helpers.js";

it.effect(
  "an entry settled at planning stays current until its accepted identity or its content changes",
  () => {
    const { workspace, registry, cleanup } = makeInstallWorld();
    const versions = [{ version: "1.0.0", body: "Accepted guidance." }];
    registry.writeSkill("review", versions);
    const settledReview = Effect.gen(function* () {
      const settled = (yield* observeSettledInstalls({ type: Option.none() })).get("skill:review");
      if (settled === undefined) return yield* Effect.die(new Error("Expected a settled skill"));
      return settled;
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "skill",
              subject: { kind: "source", source: "@acme/skills/review" },
            }),
          );
          const planned = yield* settledReview;
          expect(yield* settledInstallsStillCurrent([planned])).toBe(true);

          versions.push({ version: "1.1.0", body: "Newer guidance." });
          registry.writeSkill("review", versions);
          yield* applyUpdateAcceptingExecutionChanges(configuredUpdateRequest({ type: "skill" }));
          const advanced = yield* settledReview;
          expect(advanced.acceptedContentKey).not.toBe(planned.acceptedContentKey);
          expect(yield* settledInstallsStillCurrent([planned])).toBe(false);
          expect(yield* settledInstallsStillCurrent([advanced])).toBe(true);

          fs.appendFileSync(
            nodePath.join(workspace.root, advanced.canonicalPath, "src", "SKILL.md"),
            "\nEdited guidance.\n",
          );
          expect(yield* settledInstallsStillCurrent([advanced])).toBe(false);
          expect(yield* settledInstallsStillCurrent([])).toBe(true);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  },
  30_000,
);
