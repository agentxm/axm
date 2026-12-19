import { describe, expect, it } from "@effect/vitest";

import { expectTypeOf } from "vitest";
import {
  checkSpecificationCorpus,
  defineSpecification,
  decodeSpecificationMetadata,
  type SpecificationMetadata,
  defineBoundEvidence,
  defineExecutionBinding,
  defineProductGoals,
  decodeProductGoalRegistry,
  decodeBoundEvidence,
  decodeExecutionBinding,
  isExecutableMethodSet,
  lintProductLanguage,
} from "./index.js";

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

it("preserves authored literals and checks the closed metadata shape when decoding", () => {
  expectTypeOf(accepted.role).toEqualTypeOf<"experience">();
  expectTypeOf<[]>().not.toExtend<SpecificationMetadata["goals"]>();
  const decoded = decodeSpecificationMetadata(accepted);
  expect(decoded).toEqual({ ok: true, value: accepted });
  if (decoded.ok) expectTypeOf(decoded.value).toEqualTypeOf<SpecificationMetadata>();
  expect(decodeSpecificationMetadata({ ...accepted, extra: "unexpected" }).ok).toBe(false);
  expect(decodeSpecificationMetadata({ ...accepted, goals: [] }).ok).toBe(false);
});

const localGoals = defineProductGoals({
  "workspace-intent-fidelity": {
    outcome: "Workspace state always reflects explicitly expressed intent.",
  },
});

it("distinguishes authored contracts from malformed goals, bindings and evidence", () => {
  const binding = defineExecutionBinding({
    requirements: [accepted.requirement],
    boundary: "binary",
    rationale: "Observe the installed command.",
  });
  const gates = defineBoundEvidence([
    { gate: "typecheck", verifies: "References have a known type." },
  ]);
  expectTypeOf(binding.boundary).toEqualTypeOf<"binary">();
  expect(decodeExecutionBinding(binding)).toEqual({ ok: true, value: binding });
  expect(decodeExecutionBinding({ ...binding, requirements: [] }).ok).toBe(false);
  expect(decodeBoundEvidence(gates)).toEqual({ ok: true, value: gates });
  expect(decodeBoundEvidence([]).ok).toBe(false);
  expect(decodeProductGoalRegistry(localGoals)).toEqual({ ok: true, value: localGoals });
  expect(decodeProductGoalRegistry({ broken: {} }).ok).toBe(false);
  expect(isExecutableMethodSet(accepted.methods)).toBe(true);
  expect(isExecutableMethodSet([])).toBe(false);
  expect(lintProductLanguage(accepted.title)).toBeUndefined();
  expect(lintProductLanguage("Uses runInstall")).toContain("runInstall");
});

const corpus = (
  specifications: readonly SpecificationMetadata[],
  overrides: Partial<Parameters<typeof checkSpecificationCorpus>[0]> = {},
) =>
  checkSpecificationCorpus({
    specifications: specifications.map((metadata, index) => ({
      source: `packages/core/example/src/install/rule-${index}.spec.ts`,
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
