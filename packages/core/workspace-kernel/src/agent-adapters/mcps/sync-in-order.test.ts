/**
 * Validating several inline MCP servers in order must not lose a refusal that
 * a later server has when validated on its own.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type { McpServerDeclaration } from "./expected-entry.js";
import {
  validateInlineMcpServerTargets,
  validateInlineMcpServerTargetsInOrder,
  type InlineMcpServerCandidate,
} from "./sync.js";

const nativeDirectoryInputs = { skillsDirectoryOverrides: {} };

const remote = (url: string): McpServerDeclaration => ({
  kind: "inline",
  connection: { transport: "streamable-http", url },
  enabled: true,
});

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

/** A real workspace directory removed when the case ends. */
const withWorkspace = <A, E, R>(use: (root: string) => Effect.Effect<A, E, R>) =>
  Effect.acquireUseRelease(
    Effect.sync(() => mkdtempSync(nodePath.join(tmpdir(), "axm-mcp-in-order-"))),
    use,
    (root) => Effect.sync(() => rmSync(root, { recursive: true, force: true })),
  ).pipe(Effect.provide(NodeServices.layer));

/** Validate each server on its own, as separate calls do. */
const oneAtATime = (
  agentIds: ReadonlyArray<string>,
  root: string,
  candidates: ReadonlyArray<InlineMcpServerCandidate>,
) =>
  Effect.forEach(candidates, (candidate) =>
    validateInlineMcpServerTargets(agentIds, {
      nativeDirectoryInputs,
      workspaceRoot: root,
      ...candidate,
    }).pipe(Effect.map((plan) => ({ serverName: candidate.serverName, plan }))),
  );

describe("inline MCP validation in server order", () => {
  it.effect("stops at a later server's refusal with the refusal it has on its own", () =>
    withWorkspace((root) =>
      Effect.gen(function* () {
        mkdirSync(nodePath.join(root, ".pi"));
        writeFileSync(
          nodePath.join(root, ".pi/mcp.json"),
          json({
            mcpServers: { foo_bar: { type: "http", url: "https://mcp.example.test/other" } },
          }),
        );
        const candidates = [
          { serverName: "alpha", entry: remote("https://mcp.example.test/alpha") },
          { serverName: "foo-bar", entry: remote("https://mcp.example.test/foo-bar") },
          { serverName: "gamma", entry: remote("https://mcp.example.test/gamma") },
        ];
        const separate = yield* oneAtATime(["pi"], root, candidates).pipe(Effect.flip);
        const shared = yield* validateInlineMcpServerTargetsInOrder(
          ["pi"],
          { nativeDirectoryInputs, workspaceRoot: root },
          candidates,
        ).pipe(Effect.flip);
        expect(shared).toEqual(separate);
        expect(shared).toMatchObject({ _tag: "McpConfigInvalid" });
      }),
    ),
  );
});
