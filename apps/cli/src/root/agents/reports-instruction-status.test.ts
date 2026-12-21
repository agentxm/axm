import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { AgentDetectionRoots } from "@agentxm/workspace-kernel/agent-adapters";
import { makeSpecWorkspace } from "../../test-support/install-harness.js";
import { handleAgentsList } from "./list.js";

describe("Human agent inventory", () => {
  const list = (agents: string[], detected = false) => {
    const workspace = makeSpecWorkspace({
      settings: { agents },
      screen: { kind: "human", columns: 140 },
    });
    return workspace.provide(
      handleAgentsList({ detected, available: false }).pipe(
        Effect.provideService(AgentDetectionRoots, {
          home: workspace.userHome,
          configHome: workspace.userHome,
        }),
        Effect.map(() => workspace.streams?.lines("stdout").join("\n")),
        Effect.ensuring(Effect.sync(workspace.cleanup)),
      ),
    );
  };

  it.effect("offers the catalog when an initialized workspace has no agents", () =>
    Effect.gen(function* () {
      const output = yield* list([]);
      expect(output).toContain("No coding agents configured or detected");
      expect(output).toContain("axm agents list --available");
      expect(output).not.toContain("axm init");
    }),
  );

  it.effect("keeps instruction status separate from detection", () =>
    Effect.gen(function* () {
      const output = yield* list(["claude-code"]);
      expect(output).toContain("1 configured");
      expect(output).toContain("Claude Code");
      expect(output).toContain("Instructions");
      expect(output).toMatch(/Configured\s+Detected\s+Instructions/u);
      expect(output).toMatch(/Claude Code\s+yes\s+no\s+manual/u);
      expect(output).not.toContain("Rules");
      const filtered = yield* list(["claude-code"], true);
      expect(filtered).toContain("No coding agents detected");
      expect(filtered).toContain("axm agents list --available");
    }),
  );
});
