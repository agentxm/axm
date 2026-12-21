import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";

import { AgentOutputStatusSchema, type AgentOutputReasonCode } from "./index.js";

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
