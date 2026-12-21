import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { afterEach } from "vitest";

import { McpServerManifestSchema } from "@agentxm/extension-model/unstable/mcps/manifest-schema";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import {
  applyExecution,
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
} from "../test-support/authoring-workspace.js";
import {
  NATIVE_MCP_FILES,
  NATIVE_MCP_KEY,
  importedRemote,
  nativeMcpDiscovery,
  readImportedMcpDeclaration,
  writeNativeRemoteMcp,
} from "../test-support/native-mcp.js";
import { ImportNativeExtension } from "./import-native-extension.js";

describe("Converting a native MCP connection into an authored extension", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  for (const targetName of [NATIVE_MCP_KEY, "context"])
    it.effect(
      `creates the requested ${targetName} extension with the complete remote definition`,
      () =>
        Effect.gen(function* () {
          const created = makeAuthoringWorkspace({
            owner: "@acme",
            agents: ["claude-code", "cursor"],
          });
          cleanups.push(created.cleanup);
          // Identical declarations in two agent files represent the same server.
          for (const relative of NATIVE_MCP_FILES) writeNativeRemoteMcp(created, relative);

          const resolution = yield* Effect.gen(function* () {
            const candidate = yield* ImportNativeExtension.prepare({
              type: "mcp-server",
              target: `@acme/mcps/${targetName}`,
              enable: true,
              discovery: nativeMcpDiscovery(created),
            });
            return yield* ImportNativeExtension.previewOrApply(candidate, applyExecution);
          }).pipe(Effect.scoped, Effect.provide(authoringWorkspaceLayer(created)));

          expect(deriveOperationOutcome(resolution), JSON.stringify(resolution)).toBe("applied");
          const manifest = Schema.decodeUnknownSync(McpServerManifestSchema)(
            JSON.parse(created.read(`mcps/${targetName}/mcp.json`) ?? "null"),
          );
          expect(manifest).toMatchObject({ owner: "@acme", type: "mcp-server", name: targetName });
          expect(manifest.server.remotes).toHaveLength(1);
          const remote = manifest.server.remotes?.[0];
          if (remote === undefined) throw new Error("Expected the converted remote definition");
          expect(remote.url).toBe(importedRemote.url);
          expect(remote.headers).toEqual(
            Object.keys(importedRemote.headers).map((name) => ({
              name,
              isRequired: true,
              isSecret: false,
            })),
          );
          expect(created.settings()).toMatchObject({
            mcpServers: {
              [targetName]: {
                bindings: Object.entries(importedRemote.headers).map(([name, value]) => ({
                  target: { kind: "header", name },
                  value,
                })),
              },
            },
          });

          expect(readImportedMcpDeclaration(created, targetName).source).toBe("workspace");
        }),
    );
});
