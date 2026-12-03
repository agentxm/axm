import { describe, expect, it } from "@effect/vitest";
import {
  makeWorkspaceReadModel,
  type DesiredExtensionNode,
  type CanonicalObservation,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  desiredConstraintOf,
  WorkspaceReadModelTest,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import * as Effect from "effect/Effect";

import type { WorkspaceRuleContext } from "../../workspace-context.js";
import { desiredStateReconcilableRule } from "./desired-state-reconcilable.js";

const makeContext = (
  desired: DesiredExtensionNode,
  observation: CanonicalObservation,
): Effect.Effect<WorkspaceRuleContext> =>
  Effect.gen(function* () {
    const workspace = yield* makeWorkspaceReadModel("project");
    return {
      subject: { root: "/workspace", scope: "project" },
      workspace,
      axmDirExists: Effect.succeed(true),
      health: {
        desiredState: Effect.succeed({
          packMembership: [],
          nodes: [desired],
          mcpSourceClosures: [],
          problems: [],
        }),
        canonicalObservations: Effect.succeed([
          {
            desired,
            observation,
          },
        ]),
      },
      displayRoot: "",
    } satisfies WorkspaceRuleContext;
  }).pipe(
    Effect.provide(
      WorkspaceReadModelTest({
        workspaceRoot: "/workspace",
        userHome: "/user",
      }),
    ),
    Effect.orDie,
  );

const runCheckWithObservation = (
  desired: DesiredExtensionNode,
  observation: CanonicalObservation,
) =>
  Effect.gen(function* () {
    const context = yield* makeContext(desired, observation);
    return yield* desiredStateReconcilableRule.check(context);
  });

describe("workspace/desired-state-reconcilable canonical modifications", () => {
  it.effect("describes a materialized package-tree integrity mismatch", () => {
    const desired = {
      type: "skill",
      name: "installed-skill",
      identity: {
        authority: "registry",
        fqn: "@test/skills/installed-skill",
        registry: { sourceName: undefined, endpoint: undefined },
      },
      source: "@test/skills/installed-skill@1.0.0",
      enabled: true,
      constraint: desiredConstraintOf("1.0.0"),
      origins: [],
    } satisfies DesiredExtensionNode;
    const observation = {
      type: "skill",
      name: "installed-skill",
      status: "materialization-mismatch",
      path: "/workspace/agent_extensions/registry.agentxm.ai/@test/skills/installed-skill",
    } satisfies CanonicalObservation;

    return Effect.gen(function* () {
      const findings = yield* runCheckWithObservation(desired, observation);

      expect(findings).toHaveLength(1);
      expect(findings[0]).toMatchObject({
        severity: "error",
        message:
          "skill '@test/skills/installed-skill' differs from its accepted materialized package-tree integrity.",
      });
    });
  });
});
