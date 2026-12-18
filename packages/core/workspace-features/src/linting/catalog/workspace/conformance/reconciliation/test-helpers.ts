import * as Effect from "effect/Effect";

import { desiredConstraintOf } from "@agentxm/workspace-kernel/workspace-state/testing";
import type {
  CanonicalObservation,
  DesiredExtensionNode,
} from "@agentxm/workspace-kernel/workspace-state";
import type { WorkspaceRuleContext } from "../../../../workspace-context.js";
import { desiredStateReconcilableRule } from "../../desired-state-reconcilable.js";
import { sourceEndpointsAlignedRule } from "../../source-endpoints-aligned.js";
import { contextFor, validSettings, type WorkspaceRuleConformanceCase } from "../test-helpers.js";

const treeIntegrity = `sha256-tree-v2:${"0".repeat(64)}`;

const sourceEndpointContext = (configuredEndpoint: string) =>
  contextFor({
    settings: validSettings({
      agents: ["claude-code"],
      sources: [{ name: "company", type: "registry", location: configuredEndpoint }],
      skills: {
        "react-router": "company:@remix-run/skills/react-router",
      },
    }),
    lockfile: {
      _tag: "valid",
      contents: {
        lockfileVersion: 1,
        skills: {
          "react-router": {
            source: {
              type: "registry",
              url: "https://registry.example.test",
            },
            identity: { owner: "@remix-run", name: "react-router" },
            resolved: {
              version: "1.0.0",
              integrity:
                "sha512-W6hmaNcCrEx5sOAbpgd9XOw+u68VBl+mKXJFoIxt5kihKN1+FVD/jdm1bqL40gSWuROKd0lEc0d45/aL2aNWqg==",
              publisherBindingId: "hbnd_review",
            },
            treeIntegrity,
          },
        },
      },
    },
  });

export const sourceEndpointsAlignedConformance: WorkspaceRuleConformanceCase = {
  rule: sourceEndpointsAlignedRule,
  satisfied: () => sourceEndpointContext("https://registry.example.test"),
  violated: () => sourceEndpointContext("https://registry.changed.test"),
  expectedFindings: [
    {
      message:
        "The lockfile lists registry https://registry.example.test for 'skill:react-router', but source 'company' now points to https://registry.changed.test. Switch sources explicitly before syncing.",
      location: { file: "axm.json" },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: { _tag: "absent" } }),
};

const desiredSkill = {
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

const desiredStateContext = (observation: CanonicalObservation) =>
  contextFor({ settings: validSettings(), lockfile: { _tag: "absent" } }).pipe(
    Effect.map(
      (context) =>
        ({
          ...context,
          health: {
            desiredState: Effect.succeed({
              packMembership: [],
              nodes: [desiredSkill],
              mcpSourceClosures: [],
              problems: [],
            }),
            canonicalObservations: Effect.succeed([{ desired: desiredSkill, observation }]),
          },
        }) satisfies WorkspaceRuleContext,
    ),
  );

export const desiredStateReconcilableConformance: WorkspaceRuleConformanceCase = {
  rule: desiredStateReconcilableRule,
  satisfied: () =>
    desiredStateContext({
      type: "skill",
      name: "installed-skill",
      status: "usable",
      path: "/workspace/skills/installed-skill",
    }),
  violated: () =>
    desiredStateContext({
      type: "skill",
      name: "installed-skill",
      status: "corrupt",
      path: "/workspace/skills/installed-skill",
    }),
  expectedFindings: [
    {
      message: "skill '@test/skills/installed-skill' is unreadable or invalid.",
      location: { file: "/workspace/skills/installed-skill" },
    },
  ],
  inapplicable: () => contextFor({ settings: validSettings(), lockfile: { _tag: "absent" } }),
};
