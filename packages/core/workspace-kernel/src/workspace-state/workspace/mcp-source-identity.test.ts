import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";
import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";

import { desiredMcpSourceKey } from "./desired-identity.js";
import { McpSourceKey } from "./mcp-source-identity.js";
import { makeRegistryMcpServerLockEntry } from "./test-stubs.js";

const owner = decodeHandleSync("@acme");

describe("MCP source keys", () => {
  it("derives one key for an accepted row and the bound declaration it resolves", () => {
    const endpoint = decodeRegistryEndpointSync("https://registry.example.com");
    const row = makeRegistryMcpServerLockEntry({ owner, name: "context", endpoint });
    const fromRow = McpSourceKey.fromLockEntry(row);
    // An explicit Pack-member endpoint and a settings declaration through an
    // alias of the same endpoint name one source.
    for (const sourceName of [undefined, "corp"]) {
      expect(
        desiredMcpSourceKey({
          authority: "registry",
          fqn: "@acme/mcps/context",
          registry: { sourceName, endpoint: decodeRegistryEndpointSync(`${endpoint.href}/`) },
        }),
      ).toEqual(Option.some(fromRow));
    }
  });
});
