import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { RuleManager } from "@agentxm/workspace-kernel/materialization";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { injectWriteFaults } from "@agentxm/workspace-kernel/settlement/testing";
import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { applyUpdate, configuredUpdateRequest, expectResolved } from "./test-helpers.js";

it.effect.each([
  { policy: "keep", coupled: true, direct: false, reverse: false },
  { policy: "keep", coupled: true, direct: false, reverse: true },
  { policy: "advance", coupled: true, direct: false, reverse: false },
  { policy: "add", coupled: true, direct: false, reverse: true },
  { policy: "keep", coupled: false, direct: false, reverse: false },
  { policy: "advance", coupled: false, direct: false, reverse: false },
  { policy: "keep", coupled: true, direct: true, reverse: false },
  { policy: "advance", coupled: true, direct: true, reverse: false },
])(
  "update both Packs, Toolkit policy $policy, shared Skill $coupled, direct Rule $direct, reversed $reverse, writes one complete region per changing transaction",
  ({ policy, coupled, direct, reverse }) => {
    const { workspace, registry, cleanup } = makeInstallWorld({
      settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
    });
    const accepted = [{ version: "1.0.0", body: "Initial." }];
    const shared = { "@acme/skills/review": "^1.0.0" };
    const creating = policy === "add";
    const both = policy !== "keep";
    const partner = coupled ? shared : { "@acme/skills/audit": "^1.0.0" };
    if (!coupled) registry.writeSkill("audit", accepted);
    const reviewing = { version: "1.0.0", dependencies: partner };
    registry.writeSkill("review", accepted);
    registry.writeRule("policy", accepted);
    const toolkit = {
      version: "1.0.0",
      dependencies: creating ? shared : { ...shared, "@acme/rules/policy": "^1.0.0" },
    };
    registry.writePack("toolkit", [toolkit]);
    registry.writePack("reviewing", [reviewing]);
    const installPack = (source: string) =>
      applyInstallAcceptingExecutionChanges(
        installRequest({ type: "pack", subject: { kind: "source", source } }),
      );
    let armed = false;
    const addToBoth = coupled && both && !direct;
    const failFirst = coupled && both && direct;
    const writes: string[] = [];
    const renders: string[][] = [];
    const recorder = injectWriteFaults((op) => {
      if (
        armed &&
        (op.kind === "writeFileString" || op.kind === "writeFile" || op.kind === "rename") &&
        op.path === path.join(workspace.root, "AGENTS.md")
      ) {
        writes.push(workspace.exists("AGENTS.md") ? workspace.readFile("AGENTS.md") : "");
        return failFirst && writes.length === 1;
      }
      return false;
    });
    return workspace
      .provide(
        Effect.gen(function* () {
          if (direct) {
            const installed = yield* applyInstallAcceptingExecutionChanges(
              installRequest({
                type: "rule",
                subject: { kind: "source", source: "@acme/rules/policy" },
              }),
            );
            expect(deriveOperationOutcome(installed)).toBe("applied");
            expect(installed.units[0]?.artifact?.nativeLocations).toContainEqual(
              expect.objectContaining({
                address: expect.objectContaining({ kind: "region" }),
                state: "created",
                configuredConsumers: ["claude-code"],
              }),
            );
          }
          const packs = ["@acme/packs/toolkit", "@acme/packs/reviewing"];
          if (reverse) packs.reverse();
          for (const source of packs) {
            const installed = yield* installPack(source);
            expect(deriveOperationOutcome(installed)).toBe("applied");
            if (!creating && !direct && source.endsWith("/toolkit"))
              expect(installed.units[0]?.artifact?.nativeLocations).toContainEqual(
                expect.objectContaining({
                  address: expect.objectContaining({ kind: "region" }),
                  state: "created",
                  configuredConsumers: ["claude-code"],
                }),
              );
          }
          if (both)
            registry.writeRule("policy", [...accepted, { version: "1.1.0", body: "Advanced." }]);
          if (addToBoth) {
            registry.writeRule("extra", accepted);
            const dependencies = { ...shared, "@acme/rules/policy": "^1.0.0" };
            registry.writePack("toolkit", [
              toolkit,
              {
                version: "1.1.0",
                dependencies: { ...dependencies, "@acme/rules/extra": "^1.0.0" },
              },
            ]);
          }
          registry.writeRule("other", accepted);
          registry.writePack("reviewing", [
            reviewing,
            { version: "1.1.0", dependencies: { ...partner, "@acme/rules/other": "^1.0.0" } },
          ]);
          const manager = yield* RuleManager;
          armed = true;
          if (failFirst) {
            const before = workspace.snapshot();
            const failed = expectResolved(yield* applyUpdate(configuredUpdateRequest({})));
            // A configured sweep cannot promise whole-operation rollback.
            // Inspect the failed group and every workspace byte independently.
            expect(failed.atomicity.declared).toBe("non-rollbackable");
            expect(failed.units).toMatchObject([
              { id: "rules/policy, @acme/packs/toolkit, @acme/packs/reviewing", state: "failed" },
            ]);
            expect(failed.units[0]?.disposition).toBeUndefined();
            expect(failed.units[0]?.error?.detail).toContain("AGENTS.md");
            expect(workspace.snapshot()).toEqual(before);
            expect(writes).toHaveLength(1);
          }
          const update = expectResolved(
            yield* applyUpdate(configuredUpdateRequest({})).pipe(
              Effect.provideService(RuleManager, {
                ...manager,
                observedProjectionPlans: (options, use) =>
                  manager.observedProjectionPlans(options, (observed) => {
                    if (options?.nativeInsertionEligibleNames !== undefined)
                      renders.push([...options.nativeInsertionEligibleNames]);
                    return use(observed);
                  }),
              }),
            ),
          );
          const final = workspace.readFile("AGENTS.md");
          const evidence = {
            both,
            coupled,
            renders,
            writes,
            final,
            units: update.units.map((unit) => [unit.id, unit.state]),
          };

          expect(evidence.units, JSON.stringify(evidence)).toEqual(
            coupled
              ? [[(direct ? "rules/policy, " : "") + packs.join(", "), "committed"]]
              : [
                  ["@acme/packs/toolkit", both ? "committed" : "unchanged"],
                  ["@acme/packs/reviewing", "committed"],
                ],
          );
          if (coupled && !direct) {
            const members = update.units[0]?.artifact?.members ?? [];
            expect(members.map((member) => member.id)).toEqual(packs);
            for (const member of members) {
              const changed = both || member.id === "@acme/packs/reviewing";
              expect(member.changed, member.id).toBe(changed);
              const projection = member.artifact.members?.at(-1);
              expect(projection?.artifact.nativeLocations?.[0]?.configuredConsumers).toEqual([
                "claude-code",
              ]);
              expect(
                projection?.artifact.nativeLocations?.[0]?.aliases.map((alias) =>
                  path.basename(alias),
                ),
              ).toEqual(["AGENTS.md", "CLAUDE.md"]);
              expect(projection).toMatchObject({
                id: "projection:aggregate-units",
                changed,
                artifact: { path: "AGENTS.md", change: changed ? "updated" : "unchanged" },
              });
              expect(
                projection?.artifact.nativeLocations?.map((location) => location.state),
              ).toEqual([creating ? "created" : changed ? "updated" : "unchanged"]);
            }
          }
          expect(final).toContain("Guidance for policy");
          expect(final).toContain("Guidance for other");
          const count = !coupled && both ? 2 : 1;
          expect(writes).toHaveLength(count + Number(failFirst));
          if (addToBoth) expect(final).toContain("Guidance for extra");
          expect(renders).toEqual(
            creating
              ? [["other", "policy", "extra"]]
              : addToBoth
                ? [["extra", "other"]]
                : count === 1
                  ? [["other"]]
                  : [[], ["other"]],
          );
          expect(final).toContain("Guidance for policy: " + (both ? "Advanced." : "Initial."));
          if (creating) {
            expect(writes[0]).toBe("");
            expect(workspace.readFile("CLAUDE.md")).toEqual(final);
          } else expect(writes[0]).toContain("Initial.");
        }),
      )
      .pipe(
        Effect.provide(Layer.provideMerge(recorder, NodeServices.layer)),
        Effect.ensuring(Effect.sync(cleanup)),
      );
  },
);
