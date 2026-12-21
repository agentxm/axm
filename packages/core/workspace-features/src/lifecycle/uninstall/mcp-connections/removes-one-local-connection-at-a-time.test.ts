import { fileRegistryPackagePath } from "../../../testing/install-world.js";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { readSettings } from "../../install/test-helpers.js";
import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
} from "../../../testing/install-world.js";
import { applyUninstall, uninstallRequest } from "../test-helpers.js";

describe("Uninstall a locally named MCP connection", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("retains the shared package and lock row until the last connection is removed", () => {
    const world = makeInstallWorld();
    cleanups.push(world.cleanup);
    const { workspace, registry } = world;
    registry.writeMcp("context", [{ version: "1.0.0" }]);
    return workspace
      .provide(
        Effect.gen(function* () {
          for (const localName of ["work-context", "personal-context"]) {
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type: "mcp-server",
                subject: { kind: "source", source: "@acme/mcps/context" },
                localName,
              }),
            );
          }

          const removed = yield* applyUninstall(
            uninstallRequest({ type: "mcp-server", selector: "work-context" }),
          );
          expect(deriveOperationOutcome(removed), JSON.stringify(removed)).toBe("applied");

          expect(readSettings(workspace)).toMatchObject({
            mcpServers: { "personal-context": { source: "test:@acme/mcps/context" } },
          });
          expect(JSON.stringify(readSettings(workspace))).not.toContain("work-context");
          expect(workspace.readFile(".mcp.json")).not.toContain("work-context");
          expect(workspace.readFile(".mcp.json")).toContain("personal-context");
          expect(
            workspace.exists(`${fileRegistryPackagePath(registry, "mcps", "context")}/mcp.json`),
          ).toBe(true);
          expect(workspace.readFile("axm.lock")).toContain('version = "1.0.0"');

          yield* applyUninstall(
            uninstallRequest({ type: "mcp-server", selector: "personal-context" }),
          );

          expect(workspace.exists(fileRegistryPackagePath(registry, "mcps", "context"))).toBe(
            false,
          );
          expect(workspace.readFile("axm.lock")).not.toContain('version = "1.0.0"');
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "removes the declaration without consulting credential storage when the manifest is unreadable",
    () => {
      const world = makeInstallWorld();
      cleanups.push(world.cleanup);
      const { workspace, registry } = world;
      registry.writeMcp("context", [{ version: "1.0.0" }]);
      return workspace
        .provide(
          Effect.gen(function* () {
            yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type: "mcp-server",
                subject: { kind: "source", source: "@acme/mcps/context" },
                localName: "work-context",
              }),
            );
            workspace.writeFile(
              `${fileRegistryPackagePath(registry, "mcps", "context")}/mcp.json`,
              "{",
            );

            const result = yield* applyUninstall(
              uninstallRequest({ type: "mcp-server", selector: "work-context" }),
            );
            expect(deriveOperationOutcome(result), JSON.stringify(result)).toBe("applied");
            expect(JSON.stringify(readSettings(workspace))).not.toContain("work-context");
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );
});
