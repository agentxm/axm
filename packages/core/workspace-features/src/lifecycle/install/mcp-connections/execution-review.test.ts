import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import {
  deriveOperationOutcome,
  type PlanRiskCondition,
} from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { InstallExtensions } from "../install-extensions.js";
import { applyActivation } from "../../activation/test-helpers.js";
import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
} from "../../../testing/install-world.js";

const executionChanges = (risks: ReadonlyArray<PlanRiskCondition> = []) =>
  risks.flatMap((risk) =>
    risk.level === "override-required" ? (risk.executionChanges ?? []) : [],
  );

describe("MCP execution review through workspace lifecycle", () => {
  it.effect(
    "reviews an endpoint query change even when the displayed destinations are identical",
    () => {
      const { workspace, registry, cleanup } = makeInstallWorld();
      registry.writeMcp("remote", [
        {
          version: "1.0.0",
          files: {
            "mcp.json": JSON.stringify({
              owner: "@acme",
              type: "mcp-server",
              name: "remote",
              version: "1.0.0",
              server: {
                name: "ai.acme/remote",
                version: "1.0.0",
                description: "Remote context",
                remotes: [
                  {
                    type: "streamable-http",
                    url: "https://mcp.example.test/mcp?tenant={tenant}",
                    variables: { tenant: { isRequired: true } },
                  },
                ],
              },
            }),
          },
        },
      ]);
      const request = (tenant: string) =>
        installRequest({
          type: "mcp-server",
          subject: { kind: "source", source: "@acme/mcps/remote" },
          nativeOauth: true,
          localName: "design",
          bind: [`url-variable/tenant=${tenant}`],
        });
      return workspace
        .provide(
          Effect.gen(function* () {
            const initial = yield* applyInstallAcceptingExecutionChanges(request("first-tenant"));
            expect(deriveOperationOutcome(initial)).toBe("applied");
            expect(
              initial.units
                .flatMap((unit) => unit.artifact?.agentOutputStatuses ?? [])
                .flatMap((agent) => agent.manualActions ?? []),
            ).toContainEqual(expect.stringContaining("/mcp in Claude Code and select design"));
            const before = workspace.snapshot();
            const changed = yield* InstallExtensions.prepare(request("second-tenant"));
            const second = executionChanges(changed.execution.plan.riskConditions)[0];
            expect(second?.registrations).toEqual([{ target: "claude-code", change: "changed" }]);
            expect(second?.details).toContain("Authentication: Host-managed OAuth");
            expect(JSON.stringify(second)).not.toContain("second-tenant");
            expect(
              deriveOperationOutcome(
                (yield* InstallExtensions.previewOrApply(changed, preapprovedPlanExecution))
                  .operationResult,
              ),
            ).toBe("blocked");
            expect(workspace.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
    },
  );
  it.effect(
    "reviews a symbolic input replacement without disclosing values or writing before acceptance",
    () => {
      const { workspace, registry, cleanup } = makeInstallWorld();
      registry.writeMcp("context", [{ version: "1.0.0", secretInput: "API_TOKEN" }]);
      const request = (reference: string) =>
        installRequest({
          type: "mcp-server",
          subject: { kind: "source", source: "@acme/mcps/context" },
          bindEnv: [`environment/API_TOKEN=${reference}`],
        });
      return workspace
        .provide(
          Effect.gen(function* () {
            expect(
              deriveOperationOutcome(
                yield* applyInstallAcceptingExecutionChanges(request("WORK_TOKEN")),
              ),
            ).toBe("applied");
            const before = workspace.snapshot();
            const candidate = yield* InstallExtensions.prepare(request("PERSONAL_TOKEN"));
            const changes = executionChanges(candidate.execution.plan.riskConditions);
            expect(changes).toHaveLength(1);
            expect(changes[0]).toMatchObject({
              name: "context",
              registrations: [{ target: "claude-code", change: "changed" }],
              secretReferences: ["PERSONAL_TOKEN"],
              secretReferenceChanges: {
                previous: "known",
                added: ["PERSONAL_TOKEN"],
                removed: ["WORK_TOKEN"],
              },
            });
            expect(
              deriveOperationOutcome(
                (yield* InstallExtensions.previewOrApply(candidate, preapprovedPlanExecution))
                  .operationResult,
              ),
            ).toBe("blocked");
            expect(workspace.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
    },
  );

  it.effect(
    "reviews every active alias when updating a shared package through a disabled connection",
    () => {
      const { workspace, registry, cleanup } = makeInstallWorld({
        settings: { agents: ["codex"] },
      });
      // The external command and npm package remain identical; only the AXM package bytes change.
      const version = (value: string) => ({
        version: value,
        files: {
          "mcp.json": JSON.stringify({
            owner: "@acme",
            type: "mcp-server",
            name: "context",
            version: value,
            server: {
              name: "ai.acme/context",
              version: value,
              description: "Context",
              packages: [
                {
                  registryType: "npm",
                  identifier: "@acme/context",
                  version: "1.0.0",
                  transport: { type: "stdio" },
                },
              ],
            },
          }),
          "README.md": `Package content ${value}`,
        },
      });
      registry.writeMcp("context", [version("1.0.0")]);
      return workspace
        .provide(
          Effect.gen(function* () {
            for (const localName of ["disabled-context", "work-context", "personal-context"]) {
              expect(
                deriveOperationOutcome(
                  yield* applyInstallAcceptingExecutionChanges(
                    installRequest({
                      type: "mcp-server",
                      localName,
                      subject: { kind: "source", source: "@acme/mcps/context" },
                    }),
                  ),
                ),
              ).toBe("applied");
            }
            const disabled = yield* applyActivation({
              type: "mcp-server",
              name: "disabled-context",
              enabled: false,
            });
            expect(disabled._tag === "Resolved" ? disabled.outcome : disabled._tag).toBe("applied");
            registry.writeMcp("context", [version("1.0.0"), version("1.1.0")]);
            const before = workspace.snapshot();
            const candidate = yield* InstallExtensions.prepare(
              installRequest({
                type: "mcp-server",
                localName: "disabled-context",
                subject: { kind: "source", source: "@acme/mcps/context@1.1.0" },
              }),
            );
            const changes = executionChanges(candidate.execution.plan.riskConditions);
            expect(changes.map((change) => change.name).sort()).toEqual([
              "personal-context",
              "work-context",
            ]);
            expect(
              deriveOperationOutcome(
                (yield* InstallExtensions.previewOrApply(candidate, preapprovedPlanExecution))
                  .operationResult,
              ),
            ).toBe("blocked");
            expect(workspace.snapshot()).toEqual(before);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
    },
  );
});
