import { describe, expect, it } from "@effect/vitest";

import { checkSpecificationCorpus } from "./conformance.js";
import { defineSpecification, type SpecificationMetadata } from "./contract.js";

const accepted = defineSpecification({
  requirement: "cli/install/realizes-direct-intent",
  title: "Install realizes directly desired extensions",
  statement:
    "When a person installs an extension directly, the workspace records that intent and realizes it for every configured agent.",
  class: "functional",
  role: "experience",
  goals: ["extension-adoption"],
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const localGoals = {
  "workspace-intent-fidelity": {
    outcome: "Workspace state always reflects explicitly expressed intent.",
  },
};

const corpus = (
  specifications: readonly SpecificationMetadata[],
  overrides: Partial<Parameters<typeof checkSpecificationCorpus>[0]> = {},
) =>
  checkSpecificationCorpus({
    specifications: specifications.map((metadata) => ({
      source: `specifications/${metadata.requirement}.spec.ts`,
      metadata,
    })),
    localGoals,
    localGoalsSource: "specifications/product-goals.ts",
    ...overrides,
  });

describe("checkSpecificationCorpus", () => {
  it("rejects a dangling goal reference", () => {
    const issues = corpus([{ ...accepted, goals: ["no-such-goal"] }]);
    expect(issues.map((issue) => issue.message)).toContainEqual(
      expect.stringContaining("unregistered product goal `no-such-goal`"),
    );
  });

  it("rejects duplicate identities and unknown execution-binding targets", () => {
    const issues = corpus([accepted, accepted], {
      executionBindings: [
        {
          source: "apps/cli-e2e/src/install.e2e.test.ts",
          binding: {
            requirements: ["cli/install/missing"],
            boundary: "process",
            rationale: "Observes the built CLI process.",
          },
        },
      ],
    });
    const messages = issues.map((issue) => issue.message);
    expect(messages).toContainEqual(expect.stringContaining("duplicate requirement identity"));
    expect(messages).toContainEqual(expect.stringContaining("unknown requirement"));
  });
});
