import * as Effect from "effect/Effect";
import * as Predicate from "effect/Predicate";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import {
  applySync,
  applySyncAcceptingExecutionChanges,
  expectResolved,
  makeFileRegistry,
  makeSyncFixture,
  previewSync,
  syncRequest,
  type SyncFixture,
} from "../testing/sync-fixture.js";

const NATIVE = ".mcp.json";

/** Rewrite one managed entry's command, keeping everything else. */
const replaceManagedMcpCommand = (content: string, name: string, command: string): string => {
  const config: unknown = JSON.parse(content);
  if (!Predicate.isObject(config) || !Predicate.isObject(config["mcpServers"])) {
    throw new Error("Expected a native MCP configuration map");
  }
  const entry = config["mcpServers"][name];
  if (!Predicate.isObject(entry)) throw new Error(`Expected a managed ${name} MCP entry`);
  return `${JSON.stringify(
    { ...config, mcpServers: { ...config["mcpServers"], [name]: { ...entry, command } } },
    null,
    4,
  )}\n`;
};

interface ManagedOutputRow {
  readonly label: string;
  readonly name: string;
  /** The command the desired configuration renders for the entry. */
  readonly command: string;
  readonly workspace: () => SyncFixture;
}

describe("Native projection comparison", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  it.effect("recognizes both Antigravity URL spellings and refuses lossy repairs", () => {
    const url = "https://example.test/mcp";
    const workspace = makeSyncFixture({
      settings: {
        agents: ["antigravity", "antigravity-cli"],
        mcpServers: { demo: { connection: { transport: "streamable-http", url } } },
      },
    });
    cleanups.push(workspace.cleanup);
    const request = syncRequest({ types: ["mcp-server"] });
    const file = ".agents/mcp_config.json";
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applySyncAcceptingExecutionChanges(request);
          for (const demo of [{ url }, { serverUrl: url }]) {
            const input = JSON.stringify({ mcpServers: { demo } });
            workspace.writeFile(file, input);
            expect((yield* previewSync(request))._tag).toBe("AlreadyReconciled");
            expect((yield* applySyncAcceptingExecutionChanges(request))._tag).toBe(
              "AlreadyReconciled",
            );
            expect(workspace.readFile(file)).toBe(input);
          }
          for (const demo of [
            { url, enabledTools: ["read"] },
            { url, serverUrl: "https://other.test/" },
          ]) {
            const input = JSON.stringify({ mcpServers: { demo } });
            workspace.writeFile(file, input);
            for (const run of [previewSync, applySyncAcceptingExecutionChanges]) {
              const result = expectResolved(yield* run(request));
              expect(deriveOperationOutcome(result)).toBe("blocked");
              expect(result.units[0]?.message).toContain("Cannot change demo");
              expect(workspace.readFile(file)).toBe(input);
            }
          }
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  const rows: ReadonlyArray<ManagedOutputRow> = [
    {
      label: "an inline connection",
      name: "demo",
      command: "node",
      workspace: () => {
        const workspace = makeSyncFixture({
          settings: {
            owner: "@acme",
            agents: ["claude-code"],
            mcpServers: {
              demo: { connection: { transport: "stdio", command: "node", args: ["server.js"] } },
            },
          },
        });
        cleanups.push(workspace.cleanup);
        return workspace;
      },
    },
    {
      label: "a Pack-supplied connection",
      name: "context",
      command: "npx",
      workspace: () => {
        const registry = makeFileRegistry();
        cleanups.push(registry.cleanup);
        registry.writeMcp("context", [{ version: "1.0.0" }]);
        registry.writePack("toolkit", [
          { version: "1.0.0", dependencies: { "@acme/mcps/context": "^1.0.0" } },
        ]);
        const workspace = makeSyncFixture({
          settings: {
            owner: "@acme",
            agents: ["claude-code"],
            sources: [registry.source],
            packs: { toolkit: "test:@acme/packs/toolkit@^1.0.0" },
            mcpServers: {
              context: {
                distribution: {
                  kind: "package",
                  registryType: "npm",
                  identifier: "@acme/context",
                  transport: "stdio",
                },
              },
            },
          },
        });
        cleanups.push(workspace.cleanup);
        return workspace;
      },
    },
  ];

  it.effect(
    "repairs active and disabled names together, preserving a current sibling on a shared target",
    () => {
      const connection = { transport: "stdio", command: "node" };
      const workspace = makeSyncFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code", "github-copilot-cli"],
          mcpServers: {
            keep: { connection },
            update: { connection },
            disable: { connection, enabled: false },
          },
        },
      });
      cleanups.push(workspace.cleanup);
      const request = syncRequest({ types: ["mcp-server"] });
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applySyncAcceptingExecutionChanges(request);
            const initial = workspace.readFile(NATIVE);
            const changed = replaceManagedMcpCommand(initial, "update", "stale");
            const before = JSON.parse(changed);
            workspace.writeFile(
              NATIVE,
              JSON.stringify({
                ...before,
                mcpServers: { ...before.mcpServers, disable: { command: "stale" } },
              }),
            );
            const previewed = expectResolved(yield* previewSync(request));
            expect(previewed.units).toHaveLength(1);
            const applied = expectResolved(yield* applySyncAcceptingExecutionChanges(request));
            expect(deriveOperationOutcome(applied), JSON.stringify(applied)).toBe("applied");
            expect(JSON.parse(workspace.readFile(NATIVE))).toEqual(JSON.parse(initial));
            expect((yield* previewSync(request))._tag).toBe("AlreadyReconciled");
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect.each(rows)("compares $label by decoded value", (row) => {
    const workspace = row.workspace();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applySync();

          // The editor re-serialized the generated file with four-space
          // indentation: different bytes, the same decoded value.
          const generated = workspace.readFile(NATIVE);
          const equivalent = `${JSON.stringify(JSON.parse(generated), null, 4)}\n`;
          expect(equivalent).not.toBe(generated);
          workspace.writeFile(NATIVE, equivalent);

          expect((yield* previewSync())._tag).toBe("AlreadyReconciled");
          yield* applySync();
          expect(workspace.readFile(NATIVE)).toBe(equivalent);

          // A real value change is divergence: the preview reports work, and
          // leaves the file exactly as the editor left it.
          const changed = replaceManagedMcpCommand(equivalent, row.name, "python");
          workspace.writeFile(NATIVE, changed);
          const previewed = expectResolved(yield* previewSync());
          expect(deriveOperationOutcome(previewed)).toBe("previewed");
          expect(previewed.units.length).toBeGreaterThan(0);
          expect(workspace.readFile(NATIVE)).toBe(changed);

          yield* applySyncAcceptingExecutionChanges();
          expect(JSON.parse(workspace.readFile(NATIVE))).toMatchObject({
            mcpServers: { [row.name]: { command: row.command } },
          });
          expect((yield* previewSync())._tag).toBe("AlreadyReconciled");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
