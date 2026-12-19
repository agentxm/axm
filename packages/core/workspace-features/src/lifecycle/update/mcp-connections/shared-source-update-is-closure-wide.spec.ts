import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { countUnitStates, deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { DesiredStateWriter } from "@agentxm/workspace-kernel/workspace-state";
import { WorkspaceSnapshotError } from "@agentxm/workspace-kernel/settlement";
import { defineSpecification } from "@agentxm/specification-metadata";

import { makeLifecycleFixture } from "../../testing.js";
import { makeFileRegistry } from "@agentxm/registry-client/testing";
import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
} from "../../../testing/install-world.js";
import {
  applyUpdateAcceptingExecutionChanges,
  configuredUpdateRequest,
  targetedUpdateRequest,
  expectResolved,
} from "../test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/mcps/update/shared-source-update-is-closure-wide",
  title: "Updating one locally named connection advances every connection sharing its source",
  statement:
    "When an update targets one locally named package-backed MCP connection, AXM shall advance the single accepted resolution of its shared source and refresh the agent configuration of every connection to that source, rather than advancing the named connection alone.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "safe-repetition", "agent-interoperability"],
  boundaryRationale:
    "Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const SOURCE = "@acme/mcps/context";
const NAMED = "work-context";
const SIBLING = "personal-context";

describe("Update a shared MCP source closure", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect.each(["workspace", "targeted"] as const)(
    "restores a failed MCP publication and preserves other units during a %s update",
    (scope) => {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      const names = ["alpha", "zulu"];
      for (const name of names) registry.writeMcp(name, [{ version: "1.0.0" }]);
      const workspace = makeLifecycleFixture({
        sources: "live",
        settings: { owner: "@acme", agents: ["claude-code"], sources: [registry.source] },
      });
      cleanups.push(workspace.cleanup);
      return workspace
        .provide(
          Effect.gen(function* () {
            for (const name of names) {
              const result = yield* applyInstallAcceptingExecutionChanges(
                installRequest({
                  type: "mcp-server",
                  subject: { kind: "source", source: `@acme/mcps/${name}` },
                  localName: name,
                }),
              );
              expect(deriveOperationOutcome(result)).toBe("applied");
              registry.writeMcp(name, [{ version: "1.0.0" }, { version: "2.0.0" }]);
            }
            const manifests = Object.keys(workspace.snapshot()).filter(
              (file) => file.startsWith("agent_extensions/") && file.endsWith("/mcp.json"),
            );
            const version = (name: string) => {
              const file = manifests.find((file) => file.endsWith("/" + name + "/mcp.json"));
              if (file === undefined)
                return expect.unreachable("Missing canonical package for " + name);
              const manifest: unknown = JSON.parse(workspace.readFile(file));
              return typeof manifest === "object" && manifest !== null && "version" in manifest
                ? manifest.version
                : undefined;
            };
            const before = workspace.readFile("axm.lock");
            const native = workspace.readFile(".mcp.json");
            const writer = yield* DesiredStateWriter;
            let reached = false;
            const result = expectResolved(
              yield* applyUpdateAcceptingExecutionChanges(
                scope === "workspace"
                  ? configuredUpdateRequest({ type: "mcp-server" })
                  : targetedUpdateRequest({ source: "@acme/mcps/zulu" }),
              ).pipe(
                Effect.provideService(DesiredStateWriter, {
                  ...writer,
                  declare: (type, args) =>
                    writer.declare(type, args).pipe(
                      Effect.andThen(
                        Effect.suspend(() => {
                          if (type !== "mcp-server" || args.name !== "zulu") return Effect.void;
                          expect(version("zulu")).toBe("2.0.0");
                          reached = true;
                          return Effect.fail(
                            new WorkspaceSnapshotError({
                              target: "axm.lock",
                              step: "verify-publication",
                              cause: "injected after durable canonical publication",
                            }),
                          );
                        }),
                      ),
                    ),
                }),
              ),
            );
            expect(reached).toBe(true);
            expect(result.units.find((unit) => unit.id.includes("zulu"))?.state).toBe("failed");
            expect(version("zulu")).toBe("1.0.0");
            expect(version("alpha")).toBe(scope === "workspace" ? "2.0.0" : "1.0.0");
            if (scope === "targeted") {
              expect(workspace.readFile("axm.lock")).toBe(before);
              expect(workspace.readFile(".mcp.json")).toBe(native);
            } else {
              expect(workspace.readFile("axm.lock")).toContain('version = "2.0.0"');
              expect(workspace.readFile("axm.lock")).toContain('version = "1.0.0"');
            }
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect(
    "projects shared MCP names using membership read after the declaration publishes",
    () => {
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      registry.writeMcp("context", [{ version: "1.0.0" }]);
      const workspace = makeLifecycleFixture({
        sources: "live",
        settings: { owner: "@acme", agents: ["claude-code"], sources: [registry.source] },
      });
      cleanups.push(workspace.cleanup);
      return workspace
        .provide(
          Effect.gen(function* () {
            for (const localName of [NAMED, SIBLING]) {
              yield* applyInstallAcceptingExecutionChanges(
                installRequest({
                  type: "mcp-server",
                  subject: { kind: "source", source: SOURCE },
                  localName,
                }),
              );
            }
            const initial = workspace.readFile(".mcp.json");
            registry.writeMcp("context", [{ version: "1.0.0" }, { version: "2.0.0" }]);
            const writer = yield* DesiredStateWriter;
            let changed = false;
            const result = expectResolved(
              yield* applyUpdateAcceptingExecutionChanges(
                configuredUpdateRequest({ type: "mcp-server" }),
              ).pipe(
                Effect.provideService(DesiredStateWriter, {
                  ...writer,
                  declare: (type, args) =>
                    writer.declare(type, args).pipe(
                      Effect.tap(() =>
                        Effect.sync(() => {
                          if (type !== "mcp-server") return;
                          const document: unknown = JSON.parse(workspace.readFile("axm.json"));
                          if (document === null || typeof document !== "object")
                            throw new Error("Expected installed settings");
                          workspace.writeFile(
                            "axm.json",
                            JSON.stringify({ ...document, agents: [] }),
                          );
                          changed = true;
                        }),
                      ),
                    ),
                }),
              ),
            );
            expect(changed).toBe(true);
            expect(deriveOperationOutcome(result)).toBe("partial");
            expect(result.units).toContainEqual(
              expect.objectContaining({
                state: "committed",
                agentOutputStatuses: expect.arrayContaining([
                  expect.objectContaining({
                    agentId: "claude-code",
                    outcome: "failed",
                    reasonCode: "stale-projection",
                  }),
                ]),
              }),
            );
            expect(workspace.readFile("axm.lock")).toContain('version = "2.0.0"');
            expect(workspace.readFile(".mcp.json")).toBe(initial);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );

  it.effect("advances one lock resolution and refreshes every local projection", () => {
    const registry = makeFileRegistry();
    cleanups.push(registry.cleanup);
    registry.writeMcp("context", [{ version: "1.0.0" }]);
    const workspace = makeLifecycleFixture({
      sources: "live",
      settings: { owner: "@acme", agents: ["claude-code"], sources: [registry.source] },
    });
    cleanups.push(workspace.cleanup);
    return workspace
      .provide(
        Effect.gen(function* () {
          for (const localName of [NAMED, SIBLING]) {
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type: "mcp-server",
                subject: { kind: "source", source: SOURCE },
                localName,
              }),
            );
          }
          const before = workspace.snapshot();
          const unchanged = expectResolved(
            yield* applyUpdateAcceptingExecutionChanges(
              configuredUpdateRequest({ type: "mcp-server", nameFilters: [NAMED, SIBLING] }),
            ),
          );
          expect(
            unchanged.units.map((unit) => [unit.id, unit.message, unit.agentOutputStatuses]),
          ).toEqual([[`mcp-server:${NAMED}`, "Resolution unchanged", undefined]]);
          expect(workspace.snapshot()).toEqual(before);
          registry.writeMcp("context", [{ version: "1.0.0" }, { version: "2.0.0" }]);

          const resolution = expectResolved(
            yield* applyUpdateAcceptingExecutionChanges(
              configuredUpdateRequest({
                type: "mcp-server",
                nameFilters: [NAMED],
                planName: "Update configured MCP extensions",
                planDescription: "Update configured MCP extensions",
              }),
            ),
          );

          expect(deriveOperationOutcome(resolution)).toBe("applied");
          expect(countUnitStates(resolution.units).committed).toBe(1);
          // One shared source, one accepted resolution: it advanced once.
          const lock = workspace.readFile("axm.lock");
          expect(lock).toContain('version = "2.0.0"');
          expect(lock).not.toContain('version = "1.0.0"');
          const projection = workspace.readFile(".mcp.json");
          expect(projection).toContain(NAMED);
          expect(projection).toContain(SIBLING);
          expect(projection).toContain("2.0.0");
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
