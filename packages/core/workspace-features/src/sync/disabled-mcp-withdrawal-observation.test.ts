/**
 * Withdrawal of a disabled MCP connection that is still active in an agent's
 * native file. The withdrawal preview plans from the disabled connection's
 * inspection, but the planned step runs against the native file as it is when
 * it runs, so an entry another writer adds after planning survives. Runs the
 * production planning over a real temporary workspace.
 */
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";

import { SyncWorkspace } from "./sync-workspace.js";
import { applySync, makeSyncFixture } from "../testing/sync-fixture.js";

const connection = { transport: "stdio", command: "node", args: ["review.js"] } as const;

/** A workspace whose `review` connection is projected, then disabled in settings only. */
const disabledWorkspace = () =>
  makeSyncFixture({
    settings: {
      owner: "@acme",
      agents: ["claude-code"],
      mcpServers: { review: { connection, enabled: true } },
    },
  });

/** The project's native MCP entries, by name. */
const nativeServers = (workspace: ReturnType<typeof disabledWorkspace>): object => {
  const native: unknown = JSON.parse(workspace.readFile(".mcp.json"));
  const servers =
    typeof native === "object" && native !== null && "mcpServers" in native
      ? native.mcpServers
      : undefined;
  return typeof servers === "object" && servers !== null ? servers : {};
};

describe("Disabled MCP withdrawal planning", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("runs the planned withdrawal against the native file as it is when it runs", () => {
    const workspace = disabledWorkspace();
    cleanups.push(workspace.cleanup);
    return Effect.gen(function* () {
      yield* workspace.provide(applySync());
      workspace.writeSettings({
        ...workspace.readSettings(),
        mcpServers: { review: { connection, enabled: false } },
      });
      const planned = yield* workspace.provide(
        SyncWorkspace.planMaterialization({ configuredAgents: ["claude-code"] }),
      );
      const step = planned.steps.find((candidate) => candidate.key === "mcp-server:disable:review");
      if (step?.readiness !== "ready") throw new Error("Expected a ready withdrawal step");
      // A foreign edit after planning: the planning observation does not hold this entry.
      workspace.writeFile(
        ".mcp.json",
        `${JSON.stringify({
          mcpServers: { ...nativeServers(workspace), foreign: { command: "foreign" } },
        })}\n`,
      );
      const outcome = yield* workspace.provide(step.run);
      expect(outcome.result).toBe("success");
      // The foreign entry written after planning survives the withdrawal.
      expect(Object.keys(nativeServers(workspace))).toEqual(["foreign"]);
    }).pipe(Effect.provide(NodeServices.layer));
  });
});
