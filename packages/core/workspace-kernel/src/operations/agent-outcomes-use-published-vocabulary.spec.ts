import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";
import { defineSpecification } from "@agentxm/specification-metadata";
import { AgentOutputStatusSchema, type AgentOutputReasonCode } from "./index.js";

export const specification = defineSpecification({
  requirement: "workspace/agent-outcomes/use-published-vocabulary",
  title: "Agent output statuses use one bounded published vocabulary",
  statement:
    "Every agent output status shall identify its extension and agent, use one of the six published lifecycle outcomes and a reason from the shared published reason-code enum, and reject unknown outcomes or reasons.",
  class: "functional",
  role: "interface",
  goals: ["workspace-intent-fidelity", "machine-automation"],
  methods: ["decision-table", "contract"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const base = {
  extensionType: "skill",
  name: "review",
  agentId: "codex",
  outcome: "current",
  reasonCode: "supported",
  reason: "This agent supports the extension.",
} as const;

describe("Published agent output status vocabulary", () => {
  for (const outcome of [
    "projected",
    "current",
    "not-applicable",
    "unsupported",
    "blocked",
    "failed",
  ]) {
    it(`accepts the ${outcome} lifecycle outcome`, () => {
      expect(Schema.decodeUnknownSync(AgentOutputStatusSchema)({ ...base, outcome })).toEqual({
        ...base,
        outcome,
      });
    });
  }

  // The outcome's reason field is the shared enum itself, so one published
  // reason beyond the base example's evidences it; the rejection row below
  // evidences its bound.
  it("accepts the published reason verified-native-unit", () => {
    const reasonCode: AgentOutputReasonCode = "verified-native-unit";
    expect(
      Schema.decodeUnknownSync(AgentOutputStatusSchema)({ ...base, reasonCode }).reasonCode,
    ).toBe(reasonCode);
  });

  for (const invalid of [
    { outcome: "ready" },
    { reasonCode: "arbitrary-reason" },
    { agentId: undefined },
    { extensionType: undefined },
    { name: undefined },
  ]) {
    it(`rejects invalid ${Object.keys(invalid).join(", ")}`, () => {
      expect(() =>
        Schema.decodeUnknownSync(AgentOutputStatusSchema)({ ...base, ...invalid }),
      ).toThrow();
    });
  }
});
