/**
 * Step collection compares what it plans with the committed workspace's
 * current output authority, not with the proposal it is planning. Runs the
 * production step collection over a real temporary workspace.
 */
import { makeConfiguredReleaseAgePolicy } from "@agentxm/workspace-kernel/resolution";
import { isDeepStrictEqual } from "node:util";

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";

import {
  agentOutputAuthorityFrom,
  captureAgentOutputAuthority,
} from "@agentxm/workspace-kernel/projection";
import {
  collectMaterializeSteps,
  StepFailureConversion,
} from "@agentxm/workspace-kernel/reconciliation";
import { DesiredStateReader, SettingsReader } from "@agentxm/workspace-kernel/workspace-state";

import { applySync, makeSyncFixture, writeAuthoredRule } from "../testing/sync-fixture.js";

describe("Materialization planning's desired-state evaluation", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "derives the prior output authority from the committed workspace, not from a proposal",
    () => {
      const workspace = makeSyncFixture({
        settings: { owner: "@acme", agents: ["claude-code"], rules: { review: "workspace" } },
      });
      cleanups.push(workspace.cleanup);
      writeAuthoredRule(workspace.root, "review", "Review every change.");
      writeAuthoredRule(workspace.root, "lint", "Lint every change.");
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applySync();
            const committed = yield* captureAgentOutputAuthority();
            // The proposal adds a Rule the committed workspace does not declare.
            const current = yield* (yield* SettingsReader).settings;
            const review = current.rules?.["review"];
            if (review === undefined) throw new Error("Expected the committed Rule");
            const settings = { ...current, rules: { ...current.rules, lint: review } };
            const proposal = yield* (yield* DesiredStateReader).evaluate({ settings });
            const proposed = yield* agentOutputAuthorityFrom(Effect.succeed(proposal));
            const adapter = yield* StepFailureConversion;
            const collected = yield* collectMaterializeSteps({
              releaseAgeEvaluation: yield* makeConfiguredReleaseAgePolicy(),
              desiredState: proposal.graph,
              settings,
              selection: { target: Option.none(), types: [] },
              inventories: "presence",
              adapter,
            });
            const prior = collected.ruleProjection.priorAuthority;
            const ruleRegions = (authority: typeof committed | undefined) =>
              (authority?.expectedRegions.rule ?? []).map((region) => region.name).sort();
            expect({
              proposed: ruleRegions(proposed),
              prior: ruleRegions(prior),
              committedPrior: isDeepStrictEqual(prior, committed),
            }).toEqual({
              proposed: ["lint", "review"],
              // The proposal's Rule is not yet the workspace's output.
              prior: ["review"],
              committedPrior: true,
            });
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
    { timeout: 60_000 },
  );
});
