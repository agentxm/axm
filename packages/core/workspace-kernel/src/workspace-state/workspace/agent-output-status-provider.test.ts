import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import {
  resolveConfiguredExtensionObservations,
  type AgentOutputStatusRequest,
} from "./agent-output-status-provider.js";
import type { AgentOutputStatus } from "../../operations/index.js";

const request = {
  type: "mcp-server",
  state: "current",
  scope: "project",
  agentIds: ["claude-code"],
  rows: [
    { name: "active", targetState: "enabled", installed: true, observedAgentIds: ["claude-code"] },
    { name: "second", targetState: "enabled", installed: true, observedAgentIds: ["claude-code"] },
    { name: "disabled", targetState: "disabled", installed: true, observedAgentIds: [] },
  ],
} as const satisfies AgentOutputStatusRequest;

const providerOutcome = (name: string): AgentOutputStatus => ({
  extensionType: "mcp-server",
  name,
  agentId: "claude-code",
  outcome: "blocked",
  reasonCode: "verified-native-unit",
  reason: "Manager observed a blocked projection.",
});

describe("resolveConfiguredExtensionObservations", () => {
  it.effect("requires native observation before claiming a Knowledge bundle is current", () =>
    Effect.gen(function* () {
      const observations = yield* resolveConfiguredExtensionObservations(
        { byExtensionType: {} },
        {
          type: "knowledge",
          state: "current",
          scope: "project",
          agentIds: ["claude-code"],
          rows: [{ name: "handbook", targetState: "enabled", installed: true }],
        },
      );
      expect(observations.get("handbook")?.agentOutputStatuses).toMatchObject([
        { outcome: "blocked", reasonCode: "native-observation-unavailable" },
      ]);
    }),
  );

  it.effect("uses provider results for enabled rows and generic outcomes for disabled rows", () =>
    Effect.gen(function* () {
      const observations = yield* resolveConfiguredExtensionObservations(
        {
          byExtensionType: {
            "mcp-server": () =>
              Effect.succeed(
                new Map(
                  ["active", "disabled"].map((name) => [
                    name,
                    { agentOutputStatuses: [providerOutcome(name)], nativeLocations: [] },
                  ]),
                ),
              ),
          },
        },
        request,
      );
      expect(observations.get("active")?.agentOutputStatuses).toMatchObject([
        { reasonCode: "verified-native-unit" },
      ]);
      expect(observations.get("second")?.agentOutputStatuses).toMatchObject([
        { outcome: "blocked", reasonCode: "native-observation-unavailable" },
      ]);
      expect(observations.get("disabled")?.agentOutputStatuses).toMatchObject([
        { outcome: "not-applicable", reasonCode: "extension-disabled" },
      ]);
    }),
  );
});
