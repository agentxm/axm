import * as fs from "node:fs";
import * as path from "node:path";
import { CurrentWorkObserver } from "@agentxm/host-primitives/work-observation";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { applyPlanExecution, deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { InstallExtensions } from "./install-extensions.js";
import { EnableExtension } from "../activation/set-activation.js";
import { applyActivation } from "../activation/test-helpers.js";
import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { addConfiguredAgent } from "../../testing/sync-fixture.js";
import { uninstallRequest } from "../uninstall/test-helpers.js";
import { UninstallExtensions } from "../uninstall/uninstall-extensions.js";

const acceptedExecution = applyPlanExecution({
  approval: "preapproved",
  acceptedPolicies: new Set(["accept-execution-changes"]),
  recovery: { command: ["install"], arguments: [] },
});

/**
 * Every route that re-renders a shared native output must recheck the retained
 * contributor it exposes again, and refuse without writing once that
 * contributor's Registry archive is no longer available. Rules and Hooks reach
 * the recheck through separate planners.
 */
describe("Current access to retained shared-output contributors", () => {
  it.effect("reviews retained Hooks together and requests consent only for the new Hook", () => {
    const { workspace, registry, cleanup } = makeInstallWorld();
    for (const name of ["alpha", "beta", "gamma"]) registry.writeHook(name, [{ version: "1.0.0" }]);
    const request = (name: string) =>
      installRequest({ type: "hook", subject: { kind: "source", source: `@acme/hooks/${name}` } });
    return workspace
      .provide(
        Effect.gen(function* () {
          for (const name of ["alpha", "beta"]) {
            const installed = yield* applyInstallAcceptingExecutionChanges(request(name));
            expect(deriveOperationOutcome(installed)).toBe("applied");
          }
          const edits: Array<number | undefined> = [];
          const review = InstallExtensions.prepare(request("gamma")).pipe(
            Effect.map(({ execution }) => {
              const risks = execution.plan.riskConditions ?? [];
              expect(risks).not.toContainEqual(expect.objectContaining({ level: "blocked" }));
              return risks.flatMap((risk) =>
                risk.level === "override-required"
                  ? (risk.executionChanges ?? []).map(({ name }) => name)
                  : [],
              );
            }),
          );
          const changes = yield* review.pipe(
            Effect.provideService(CurrentWorkObserver, {
              detailSelected: () => false,
              record: ({ kind, attributes }) => {
                if (kind === "axm.render.native") edits.push(attributes["axm.work.count"]);
              },
            }),
          );
          expect(changes).toEqual(["gamma"]);
          // One proposal changes the file. One review checks both retained registrations.
          expect(edits.filter((count) => count === 0)).toHaveLength(1);

          fs.rmSync(path.join(workspace.root, ".claude/settings.json"));
          expect((yield* review).sort()).toEqual(["alpha", "beta", "gamma"]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  });

  for (const [kind, operation] of [
    ...(
      ["install", "enable", "pack-install", "pack-drop", "add-agent", "uninstall-missing"] as const
    ).map(
      (operation) => [{ type: "rule", plural: "rules", output: "AGENTS.md" }, operation] as const,
    ),
    ...(["install", "pack-install"] as const).map(
      (operation) =>
        [{ type: "hook", plural: "hooks", output: ".claude/settings.json" }, operation] as const,
    ),
  ]) {
    it.effect(
      `refuses ${kind.type} ${operation} when a retained contributor is no longer available`,
      () => {
        const { workspace, registry, cleanup } = makeInstallWorld({
          settings: { instructionFiles: {} },
        });
        for (const name of ["alpha", "beta"]) {
          if (kind.type === "hook") registry.writeHook(name, [{ version: "1.0.0" }]);
          else registry.writeRule(name, [{ version: "1.0.0", body: `Guidance ${name}` }]);
        }
        registry.writePack("toolkit", [
          { version: "1.0.0", dependencies: { [`@acme/${kind.plural}/beta`]: "*" } },
        ]);
        const install = (name: string, version = "") =>
          Effect.gen(function* () {
            const viaPack =
              (operation === "pack-install" || operation === "pack-drop") && name === "beta";
            const candidate = yield* InstallExtensions.prepare(
              installRequest({
                type: viaPack ? "pack" : kind.type,
                subject: {
                  kind: "source",
                  source: viaPack
                    ? `@acme/packs/toolkit${version}`
                    : `@acme/${kind.plural}/${name}`,
                },
              }),
            );
            return (yield* InstallExtensions.previewOrApply(candidate, acceptedExecution))
              .operationResult;
          });
        return workspace
          .provide(
            Effect.gen(function* () {
              expect(deriveOperationOutcome(yield* install("alpha"))).toBe("applied");
              if (
                operation === "enable" ||
                operation === "uninstall-missing" ||
                operation === "pack-drop"
              )
                expect(deriveOperationOutcome(yield* install("beta"))).toBe("applied");
              if (operation === "pack-drop") {
                registry.writeSkill("extra", [{ version: "1.0.0", body: "Independent." }]);
                registry.writePack("toolkit", [
                  { version: "1.0.0", dependencies: { "@acme/rules/beta": "*" } },
                  { version: "1.1.0", dependencies: { "@acme/skills/extra": "*" } },
                ]);
              }
              const archive = registry
                .storedFiles()
                .find((file) => file.includes(`/${kind.plural}/alpha/`) && file.endsWith(".zip"));
              if (archive === undefined) throw new Error("Expected retained package archive");
              fs.rmSync(path.join(registry.root, archive));
              if (operation === "enable") {
                const disabled = yield* applyActivation({
                  type: kind.type,
                  name: "beta",
                  enabled: false,
                });
                expect(disabled._tag === "Resolved" ? disabled.outcome : disabled._tag).toBe(
                  "applied",
                );
              }
              if (operation === "uninstall-missing")
                fs.rmSync(path.join(workspace.root, kind.output));
              const before = workspace.snapshot();
              const result = yield* operation === "uninstall-missing"
                ? Effect.gen(function* () {
                    const candidate = yield* UninstallExtensions.prepare(
                      uninstallRequest({ type: kind.type, selector: "beta" }),
                    );
                    return yield* UninstallExtensions.previewOrApply(candidate, acceptedExecution);
                  })
                : operation === "add-agent"
                  ? addConfiguredAgent("gemini-cli", acceptedExecution)
                  : operation !== "enable"
                    ? install("beta", operation === "pack-drop" ? "@1.1.0" : "")
                    : Effect.gen(function* () {
                        const candidate = yield* EnableExtension.prepare({
                          type: kind.type,
                          name: "beta",
                        });
                        if (candidate._tag === "Unchanged")
                          throw new Error("Beta must be disabled before the exposure check");
                        return yield* EnableExtension.previewOrApply(candidate, acceptedExecution);
                      });
              expect(deriveOperationOutcome(result)).not.toBe("applied");
              expect(result.failure?.detail).toContain(
                "Accepted local Registry archive is unavailable",
              );
              expect(workspace.snapshot()).toEqual(before);
            }),
          )
          .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
      },
    );
  }
});
