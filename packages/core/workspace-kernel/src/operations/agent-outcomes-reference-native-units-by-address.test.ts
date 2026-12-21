import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";

import { AgentOutputStatusSchema } from "./agent-output-status.js";

const outcome = {
  extensionType: "skill",
  name: "review",
  agentId: "cursor",
  outcome: "current",
  reasonCode: "verified-native-unit",
  reason: "The native entry matches accepted content.",
} as const;

// Scope and address are independent fields, so each scope and each address
// kind appears once rather than in every combination.
const units = [
  { scope: "project", address: { kind: "entry", path: ".cursor/skills/review" } },
  { scope: "user", address: { kind: "file", path: ".cursor/config.json" } },
  {
    scope: "project",
    address: {
      kind: "key-path",
      path: ".cursor/config.json",
      keys: ["mcpServers", "name.with/a.selector"],
    },
  },
  { scope: "user", address: { kind: "region", path: "AGENTS.md", region: "rules" } },
] as const;

describe("Structured native-unit references", () => {
  for (const { scope, address } of units) {
    it(`${scope} ${address.kind} retains its address and selector boundaries`, () => {
      const document = { ...outcome, nativeUnits: [{ scope, address }] };
      expect(Schema.decodeUnknownSync(AgentOutputStatusSchema)(document)).toEqual(document);
    });
  }

  it("refuses a serialized internal map key as a native unit", () => {
    expect(() =>
      Schema.decodeUnknownSync(AgentOutputStatusSchema)({
        ...outcome,
        nativeUnits: [JSON.stringify(["project", "entry", ".cursor/skills/review", null])],
      }),
    ).toThrow();
  });
});
