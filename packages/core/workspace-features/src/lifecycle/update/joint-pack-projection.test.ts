import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { zipSync } from "fflate";
import * as Schema from "effect/Schema";
import { LockfileSchema, parseLockfileToml } from "@agentxm/workspace-kernel/workspace-state";
import { RuleManager } from "@agentxm/workspace-kernel/materialization";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { injectWriteFaults } from "@agentxm/workspace-kernel/settlement/testing";
import {
  applyInstall,
  fileRegistryPackagePath,
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { makeLifecycleFixture } from "../testing.js";
import {
  applyUpdate,
  configuredUpdateRequest,
  expectResolved,
  previewUpdate,
} from "./test-helpers.js";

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
          if (direct) {
            const [rule, ...packMembers] = update.units[0]?.artifact?.members ?? [];
            expect(rule).toMatchObject({ id: "rule:policy", changed: both });
            expect(rule?.artifact.members).toBeUndefined();
            expect(rule?.artifact.nativeLocations?.map(({ state }) => state)).toEqual([
              both ? "updated" : "unchanged",
            ]);
            expect(packMembers.map((member) => member.id)).toEqual(packs);
            for (const member of packMembers) {
              expect(
                member.artifact.members?.filter(({ id }) => id === "projection:aggregate-units"),
              ).toHaveLength(1);
            }
          }
          if (coupled && !direct) {
            const members = update.units[0]?.artifact?.members ?? [];
            expect(members.map((member) => member.id)).toEqual(packs);
            // CodeStudio's lowercase spelling may resolve to the same directory entry.
            expect(workspace.snapshot()).not.toHaveProperty(["agents.md"]);
            const aliases = workspace.exists("agents.md")
              ? ["AGENTS.md", "CLAUDE.md", "agents.md"]
              : ["AGENTS.md", "CLAUDE.md"];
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
              ).toEqual(aliases);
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

it.effect(
  "a second Pack render failure preserves the first independent Pack on the same path",
  () => {
    const { workspace, registry, cleanup } = makeInstallWorld({
      settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
    });
    const initial = { version: "1.0.0", body: "Initial." };
    const advanced = { version: "1.1.0", body: "Advanced." };
    const names = ["alpha", "beta"];
    workspace.writeFile("AGENTS.md", "# Handwritten\n");
    let armed = false;
    const writes: string[] = [];
    const fault = injectWriteFaults((op) => {
      if (
        !armed ||
        op.kind !== "writeFileString" ||
        op.path !== path.join(workspace.root, "AGENTS.md")
      )
        return false;
      writes.push(workspace.readFile("AGENTS.md"));
      return writes.length === 2;
    });
    const scenario = Effect.gen(function* () {
      for (const name of names) {
        registry.writeRule(name, [initial]);
        registry.writePack(name, [
          { version: "1.0.0", dependencies: { ["@acme/rules/" + name]: "^1.0.0" } },
        ]);
        const installed = yield* applyInstall(
          installRequest({ subject: { kind: "source", source: "@acme/packs/" + name } }),
        );
        expect(deriveOperationOutcome(installed)).toBe("applied");
      }
      for (const name of names) registry.writeRule(name, [initial, advanced]);
      const before = workspace.snapshot();
      const original = workspace.readFile("AGENTS.md");
      const first = original.replace(
        "Guidance for alpha: Initial.",
        "Guidance for alpha: Advanced.",
      );
      const complete = first.replace("Guidance for beta: Initial.", "Guidance for beta: Advanced.");
      expect(original).toContain("# Handwritten");
      expect(first).not.toBe(original);
      expect(complete).not.toBe(first);
      const alpha = fileRegistryPackagePath(registry, "rules", "alpha");
      const beta = fileRegistryPackagePath(registry, "rules", "beta");
      const lock = () =>
        Schema.decodeUnknownSync(LockfileSchema)(
          parseLockfileToml(workspace.readFile("axm.lock")).document,
        );
      const prior = lock();
      armed = true;
      const run = applyUpdate(configuredUpdateRequest({}));
      const failed = expectResolved(yield* run);
      const after = workspace.snapshot();
      expect(deriveOperationOutcome(failed)).toBe("partial");
      expect(failed.units).toMatchObject([
        { id: "@acme/packs/alpha", state: "committed" },
        { id: "@acme/packs/beta", state: "failed" },
      ]);
      expect(failed.units[1]?.error?.detail).toContain("AGENTS.md");
      expect(writes).toEqual([original, first]);
      expect(workspace.readFile("AGENTS.md")).toBe(first);
      expect(workspace.readFile("CLAUDE.md")).toBe(first);
      expect(after["CLAUDE.md"]).toBe("symlink:AGENTS.md");
      expect(workspace.readFile(path.join(alpha, "src", "RULE.md"))).toContain("Advanced.");
      expect(workspace.readFile(path.join(beta, "src", "RULE.md"))).toContain("Initial.");
      const committed = lock();
      expect(committed.rules?.["alpha"]?.resolved).toMatchObject({ version: "1.1.0" });
      expect(committed.rules?.["beta"]).toEqual(prior.rules?.["beta"]);
      expect(committed.projections?.rules).not.toEqual(prior.projections?.rules);
      expect(committed).toEqual({
        ...prior,
        rules: committed.rules,
        projections: committed.projections,
      });
      expect(after).toEqual({
        ...before,
        "AGENTS.md": expect.stringMatching(/^file:/),
        "axm.lock": expect.stringMatching(/^file:/),
        [path.join(".axm", "projection-containers.json")]: expect.stringMatching(/^file:/),
        [path.join(alpha, "rule.json")]: expect.stringMatching(/^file:/),
        [path.join(alpha, "src", "RULE.md")]: expect.stringMatching(/^file:/),
      });
      const retry = expectResolved(yield* run);
      expect(retry.units).toMatchObject([
        { id: "@acme/packs/alpha", state: "unchanged" },
        { id: "@acme/packs/beta", state: "committed" },
      ]);
      expect(lock().rules?.["beta"]?.resolved).toMatchObject({ version: "1.1.0" });
      expect(writes).toEqual([original, first, first]);
      expect(workspace.readFile("AGENTS.md")).toBe(complete);
      expect(workspace.readFile("CLAUDE.md")).toBe(complete);
    });
    return workspace
      .provide(scenario)
      .pipe(
        Effect.provide(Layer.provideMerge(fault, NodeServices.layer)),
        Effect.ensuring(Effect.sync(cleanup)),
      );
  },
);

it.effect.each(["alpha", "joint"])(
  "two Packs retain the first refusal and restore the shared package when %s changes",
  (changed) => {
    const source = "https://packages.example.test/components.zip";
    const data = (value: string) => new TextEncoder().encode(value);
    const manifest = (name: string, rule?: string) =>
      data(
        JSON.stringify({
          type: rule ? "pack" : "rule",
          owner: "@acme",
          name,
          version: "1.0.0",
          ...(rule ? { dependencies: { ["@acme/rules/" + rule]: "*" } } : {}),
        }),
      );
    // The unselected Pack's Rule occupies the selected Pack's package.
    const archive = (change?: string) =>
      zipSync(
        {
          "vendor/joint/pack.json": manifest("joint", "alpha"),
          "vendor/joint/rule.json": manifest("joint"),
          "vendor/joint/src/RULE.md": data(change === "joint" ? "Advanced." : "Initial."),
          "vendor/next/pack.json": manifest("next", "alpha"),
          "vendor/other/pack.json": manifest("other", "joint"),
          "vendor/alpha/rule.json": manifest("alpha"),
          "vendor/alpha/src/RULE.md": data(change === "alpha" ? "Advanced." : "Initial."),
        },
        { mtime: new Date("2026-01-01T00:00:00.000Z") },
      );
    let bytes = archive();
    const client = HttpClient.make((request) =>
      Effect.succeed(HttpClientResponse.fromWeb(request, new Response(bytes))),
    );
    const workspace = makeLifecycleFixture({
      sources: "live",
      settings: { agents: ["claude-code"], instructionFiles: { fileName: "AGENTS.md" } },
      httpClient: Layer.succeed(HttpClient.HttpClient, client),
    });
    const run = Effect.gen(function* () {
      for (const name of ["joint", "next", "other"]) {
        const installed = yield* applyInstallAcceptingExecutionChanges(
          installRequest({ type: "pack", subject: { kind: "source", source }, names: [name] }),
        );
        expect(deriveOperationOutcome(installed)).toBe("applied");
      }
      const before = workspace.snapshot();
      bytes = archive(changed);
      const request = configuredUpdateRequest({ type: "pack", nameFilters: ["joint", "next"] });
      const preview = expectResolved(yield* previewUpdate(request));
      expect(preview.units).toMatchObject([
        {
          state: "failed",
          error: {
            category: "validation",
            detail: expect.stringContaining("Invalid rule source for joint"),
          },
        },
      ]);
      expect(workspace.snapshot()).toEqual(before);
      const failed = expectResolved(yield* applyUpdate(request));
      expect(workspace.snapshot()).toEqual(before);
      expect(failed.units).toMatchObject([
        {
          id: "@acme/packs/joint, @acme/packs/next, rules/joint",
          state: "failed",
          error:
            changed === "joint"
              ? {
                  category: "conflict",
                  detail: expect.stringContaining("Installed package files differ from axm.lock"),
                }
              : {
                  category: "validation",
                  detail: expect.stringContaining("Invalid rule source for joint"),
                },
        },
      ]);
    });
    return workspace
      .provide(run)
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(workspace.cleanup)));
  },
);
