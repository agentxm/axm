import * as Effect from "effect/Effect";
import {
  UNCONSTRAINED_DESIRED_NODE,
  type CanonicalObservation,
  type DesiredExtensionNode,
} from "@agentxm/workspace-kernel/workspace-state";
import { describe, expect, it } from "@effect/vitest";

import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions/common";
import type { WorkspaceRuleContext } from "../../workspace-context.js";
import { configuredButNotInstalledRule } from "./configured-but-not-installed.js";
import { contextFor, validLockfile, validSettings } from "./conformance/test-helpers.js";

const RULE_ID = "workspace/configured-but-not-installed";

const PLURALS = {
  skill: "skills",
  "mcp-server": "mcps",
  subagent: "subagents",
  rule: "rules",
  hook: "hooks",
  knowledge: "knowledge",
  pack: "packs",
} as const satisfies Record<ExtensionType, string>;

/** A directly declared desired node, enabled unless stated. */
const desiredNode = (args: {
  readonly type: ExtensionType;
  readonly name: string;
  readonly enabled?: boolean;
}): DesiredExtensionNode => {
  const enabled = args.enabled ?? true;
  const source = `@acme/${PLURALS[args.type]}/${args.name}`;
  return {
    type: args.type,
    name: args.name,
    identity: {
      authority: "registry",
      fqn: source,
      registry: { sourceName: undefined, endpoint: undefined },
    },
    source,
    enabled,
    constraint: UNCONSTRAINED_DESIRED_NODE,
    origins: [{ type: "settings", localName: args.name, authority: "sourced", source, enabled }],
  };
};

const observed = (
  desired: DesiredExtensionNode,
  status: CanonicalObservation["status"] & ("missing" | "usable"),
) => ({
  desired,
  observation: {
    type: desired.type,
    name: desired.name,
    status,
    path: `/workspace/agent_extensions/registry.agentxm.ai/@acme/${PLURALS[desired.type]}/${desired.name}`,
  } satisfies CanonicalObservation,
});

/** A project context whose one observation of each desired node is given. */
const contextObserving = (observations: ReadonlyArray<ReturnType<typeof observed>>) =>
  Effect.map(
    contextFor({ settings: validSettings(), lockfile: validLockfile }),
    (context) =>
      ({
        ...context,
        health: {
          desiredState: Effect.succeed({
            packMembership: [],
            nodes: observations.map(({ desired }) => desired),
            mcpSourceClosures: [],
            problems: [],
          }),
          canonicalObservations: Effect.succeed(observations),
        },
      }) satisfies WorkspaceRuleContext,
  );

describe("workspace/configured-but-not-installed", () => {
  it.effect(
    "reports a disabled desired node like an enabled one, and nothing for usable content",
    () =>
      Effect.gen(function* () {
        const findings = yield* configuredButNotInstalledRule.check(
          yield* contextObserving([
            observed(desiredNode({ type: "skill", name: "disabled", enabled: false }), "missing"),
            observed(desiredNode({ type: "skill", name: "installed" }), "usable"),
            observed(desiredNode({ type: "pack", name: "starter" }), "usable"),
          ]),
        );
        expect(findings.map(({ ruleId, message }) => ({ ruleId, message }))).toEqual([
          {
            ruleId: RULE_ID,
            message:
              "skill 'disabled' is desired, but its canonical content is missing from agent_extensions.",
          },
        ]);
      }),
  );
});
