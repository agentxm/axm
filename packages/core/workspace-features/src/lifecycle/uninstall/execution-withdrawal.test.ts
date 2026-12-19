import * as fs from "node:fs";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { applyUninstall, previewUninstall, uninstallRequest } from "./test-helpers.js";

describe("External execution withdrawal evidence", () => {
  it.effect(
    "withdraws an MCP connection offline without requiring execution acknowledgment",
    () => {
      const { workspace, registry, cleanup } = makeInstallWorld({
        settings: { agents: ["claude-code"] },
      });
      registry.writeMcp("audit", [{ version: "1.0.0", secretInput: "API_TOKEN" }]);
      return workspace
        .provide(
          Effect.gen(function* () {
            expect(
              deriveOperationOutcome(
                yield* applyInstallAcceptingExecutionChanges(
                  installRequest({
                    type: "mcp-server",
                    subject: { kind: "source", source: "@acme/mcps/audit" },
                    bindEnv: ["environment/API_TOKEN=WORK_TOKEN"],
                  }),
                ),
              ),
            ).toBe("applied");
            // Access cannot be validated after this point; a withdrawal must not fetch or reauthorize.
            const archive = registry
              .storedFiles()
              .find((file) => file.includes("/mcps/audit/") && file.endsWith(".zip"));
            if (archive === undefined) throw new Error("Expected the fixture archive");
            fs.rmSync(path.join(registry.root, archive));
            const request = uninstallRequest({ type: "mcp-server", selector: "audit" });
            const before = workspace.snapshot();
            const preview = yield* previewUninstall(request);
            expect(workspace.snapshot()).toEqual(before);
            const changes = preview.units.flatMap((unit) => unit.artifact?.executionChanges ?? []);
            expect(changes).toHaveLength(1);
            expect(changes[0]).toMatchObject({
              extensionType: "mcp-server",
              name: "audit",
              registrations: [{ target: "claude-code", change: "removed" }],
              secretReferenceChanges: { removed: ["WORK_TOKEN"] },
            });
            expect(
              preview.riskConditions?.some((risk) => risk.id === "external-execution-changes") ??
                false,
            ).toBe(false);
            const applied = yield* applyUninstall(request);
            expect(deriveOperationOutcome(applied), JSON.stringify(applied)).toBe("applied");
          }),
        )
        .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
    },
  );
});
