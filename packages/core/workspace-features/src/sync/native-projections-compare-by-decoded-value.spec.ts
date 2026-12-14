import * as Effect from "effect/Effect";
import * as Predicate from "effect/Predicate";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { defineSpecification } from "@agentxm/specification-metadata";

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

export const specification = defineSpecification({
  requirement: "cli/native-projections-compare-by-decoded-value",
  title: "Structured native configuration changes follow values rather than formatting",
  statement:
    "When a structured native projection is re-serialized with an equivalent decoded value, reconciliation shall report it current and preserve the file, and when its decoded value diverges from the desired configuration, reconciliation shall report the divergence in preview and restore the desired value on apply.",
  class: "functional",
  role: "experience",
  goals: ["safe-repetition", "agent-interoperability"],
  boundaryRationale:
    "Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: ["cli/projection-currency-follows-state-authority"],
  supersedes: [],
  assumptions: [
    "An inline connection and a Pack-supplied Registry connection are the two ways a structured MCP projection enters desired state, so one of each stands for every structured native projection.",
  ],
  openQuestions: [],
});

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

interface ProjectionRow {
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

  const rows: ReadonlyArray<ProjectionRow> = [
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
