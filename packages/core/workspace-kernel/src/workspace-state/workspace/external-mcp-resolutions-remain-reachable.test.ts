import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import {
  SettingsSchema,
  McpServerLockEntrySchema,
  evaluateDesiredState,
  acceptedRowKey,
  desiredReachesAcceptedRow,
  McpSourceIdentity,
  McpSourceKey,
  type McpServerLockEntry,
} from "../index.js";

const accepted = (source: unknown): McpServerLockEntry =>
  Schema.decodeUnknownSync(McpServerLockEntrySchema)({
    source,
    identity: { owner: "@acme", name: "context" },
    resolved: {
      tree: `sha256-tree-v2:${"0".repeat(64)}`,
      ...(typeof source === "object" && source !== null && "type" in source && source.type === "git"
        ? { commit: "4015b57a143aec5156fd1444a017a32137a3fd0f", tree: "b".repeat(40) }
        : {}),
    },
    treeIntegrity: `sha256-tree-v2:${"0".repeat(64)}`,
  });

const evaluate = (source: string, rows: Readonly<Record<string, McpServerLockEntry>>) =>
  evaluateDesiredState({
    scope: "project",
    settings: Schema.decodeUnknownSync(SettingsSchema)({
      mcpServers: { "local-alias": { kind: "sourced", source, bindings: [], enabled: true } },
    }),
    inheritedSettings: Schema.decodeUnknownSync(SettingsSchema)({}),
    defaultRegistry: "test",
    registryEndpoints: {},
    acceptedResolutions: { lockfileVersion: 1, skills: {}, mcpServers: rows },
    packDocuments: [],
    readSet: [],
  });

describe("accepted external MCP source identity", () => {
  for (const row of [
    { source: { type: "path", path: "vendor/context" }, locator: "./vendor/context" },
    {
      source: {
        type: "git",
        url: "https://github.com/acme/extensions.git",
        path: "mcps/context",
        revision: "main",
      },
      locator: "github:acme/extensions//mcps/context@main",
    },
  ])
    it(`retains exact ${row.source.type} authority for a local connection alias`, () => {
      const entry = accepted(row.source);
      const key = McpSourceKey.fromLockEntry(entry);
      const graph = evaluate(row.locator, { [key]: entry });
      const node = graph.nodes.find((candidate) => candidate.name === "local-alias");
      if (node === undefined) return expect.fail("Expected the desired connection");
      expect(acceptedRowKey(node)).toEqual(Option.some(key));
      expect(node.identity).toMatchObject({
        fqn: "@acme/mcps/context",
        acceptedSource: McpSourceIdentity.fromLockEntry(entry),
      });
      expect(desiredReachesAcceptedRow(graph, { type: "mcp-server", key })).toBe(true);
    });

  it("does not bind a wrong source or a mismatched accepted key", () => {
    const entry = accepted({ type: "path", path: "vendor/context" });
    for (const graph of [
      evaluate("./elsewhere/context", { [McpSourceKey.fromLockEntry(entry)]: entry }),
      evaluate("./vendor/context", { wrong: entry }),
    ]) {
      const node = graph.nodes[0];
      if (node === undefined) return expect.fail("Expected the unresolved connection");
      expect(acceptedRowKey(node)).toEqual(Option.none());
      expect(node.identity).not.toHaveProperty("fqn");
    }
  });
});
