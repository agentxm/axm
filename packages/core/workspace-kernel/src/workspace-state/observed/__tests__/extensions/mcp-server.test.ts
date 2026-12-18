/**
 * MCP server subject module tests.
 *
 * Scanner composition: canonical-extensions + mcp-config (workspace + agent).
 */

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import {
  makeAgentMcpConfigOccurrence,
  makeCanonicalOccurrence,
  makeWorkspaceMcpConfigOccurrence,
} from "../../__fixtures__/occurrences.js";
import { makeMcpServerExtensionsApi } from "../../extensions/mcp-server.js";

describe("makeMcpServerExtensionsApi", () => {
  it.effect("observed composes canonical + mcp-config occurrences", () =>
    Effect.gen(function* () {
      const api = yield* makeMcpServerExtensionsApi({
        scope: "project",
        canonicalPath: () => undefined,
        loaders: {
          settings: Effect.succeed(Option.none()),
          lockfile: Effect.succeed(Option.none()),
        },
        scanners: {
          canonical: Effect.succeed([
            makeCanonicalOccurrence({
              scope: "project",
              type: "mcp-server",
              origin: "canonical-axm",
              name: "tools",
              owner: "@owner",
              contentLocation: "/ws/agent_extensions/@owner/mcps/tools",
            }),
          ]),
          mcpConfig: Effect.succeed([
            makeWorkspaceMcpConfigOccurrence({
              scope: "project",
              name: "tools",
              contentLocation: "/ws/.mcp.json",
            }),
            makeAgentMcpConfigOccurrence({
              scope: "project",
              agentId: "claude-code",
              name: "tools",
              contentLocation: "/ws/.claude/mcp.json",
            }),
          ]),
        },
      });
      const observed = yield* api.observed;
      expect(observed.map((a) => a.origin._tag).sort()).toEqual([
        "agent-mcp-config",
        "canonical-axm-mcp-server",
        "workspace-mcp-config",
      ]);
    }),
  );
});
