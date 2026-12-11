import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";
import { RuleManager } from "@agentxm/workspace-kernel/materialization";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { injectWriteFaults } from "@agentxm/workspace-kernel/settlement/testing";
import { LockfileSchema, parseLockfileToml } from "@agentxm/workspace-kernel/workspace-state";
import {
  applyInstall,
  fileRegistryPackagePath,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { applyUpdate, configuredUpdateRequest, expectResolved } from "../update/test-helpers.js";

const install = (source: string) =>
  applyInstall(installRequest({ subject: { kind: "source", source } }));

it.effect.each(["direct Rule", "Pack"] as const)(
  "%s restores its acquisition when the shared instructions write fails",
  (route) => {
    const { workspace, registry, cleanup } = makeInstallWorld({
      settings: { agents: ["codex"], instructionFiles: { fileName: "AGENTS.md" } },
    });
    const direct = route === "direct Rule";
    const initial = { version: "1.0.0", body: "Initial guidance." };
    const pack = { version: "1.0.0", dependencies: { "@acme/rules/old": "*" } };
    registry.writeKnowledge("notes", [initial]);
    registry.writeRule("style", [initial]);
    workspace.writeFile("AGENTS.md", "# Handwritten guidance\n");
    const rule = (name: string) => fileRegistryPackagePath(registry, "rules", name);
    const members = direct ? ["style"] : ["style", "extra"];
    const lock = () =>
      Schema.decodeUnknownSync(LockfileSchema)(
        parseLockfileToml(workspace.readFile("axm.lock")).document,
      );
    // Publication must follow both withdrawal and acquisition.
    const writes: Array<boolean> = [];
    let armed = false;
    const fault = injectWriteFaults((op) => {
      if (
        !armed ||
        op.kind !== "writeFileString" ||
        op.path !== path.join(workspace.root, "AGENTS.md")
      )
        return false;
      writes.push(
        !workspace.exists(rule("old")) &&
          members.every((name) => workspace.exists(`${rule(name)}/src/RULE.md`)),
      );
      return writes.length === 1;
    });

    const scenario = Effect.gen(function* () {
      expect(deriveOperationOutcome(yield* install("@acme/knowledge/notes"))).toBe("applied");
      const retained = workspace.readFile("AGENTS.md");
      expect(retained).toContain("# Handwritten guidance");
      expect(retained).toContain("<!-- axm:knowledge -->");
      if (!direct) {
        registry.writeSkill("review", [initial]);
        registry.writeRule("old", [initial]);
        registry.writeRule("extra", [initial]);
        registry.writePack("kit", [pack]);
        expect(deriveOperationOutcome(yield* install("@acme/skills/review"))).toBe("applied");
        expect(deriveOperationOutcome(yield* install("@acme/packs/kit"))).toBe("applied");
        registry.writeSkill("review", [initial, { version: "1.1.0", body: "Independent change." }]);
        registry.writePack("kit", [
          pack,
          {
            version: "1.1.0",
            dependencies: { "@acme/rules/style": "*", "@acme/rules/extra": "*" },
          },
        ]);
      }
      const before = workspace.snapshot();
      const prior = lock();
      const run = Effect.gen(function* () {
        return direct
          ? yield* install("@acme/rules/style")
          : expectResolved(yield* applyUpdate(configuredUpdateRequest({})));
      });
      armed = true;
      const failed = yield* run;
      expect(writes).toEqual([true]);
      expect(deriveOperationOutcome(failed)).toBe(direct ? "failed" : "partial");
      if (direct) {
        expect(failed.units).toMatchObject([
          { id: "rule:style", state: "failed", disposition: "restored" },
        ]);
        expect(workspace.snapshot()).toEqual(before);
      } else {
        const after = lock();
        expect(after).toEqual({ ...prior, skills: after.skills });
        expect(after.skills).not.toEqual(prior.skills);
        // The independent Skill publishes its package and the lock, superseding
        // the lock's previous insertion receipt. All other bytes must match.
        const skill = fileRegistryPackagePath(registry, "skills", "review");
        const body = path.join(skill, "src", "SKILL.md");
        expect(workspace.readFile(body)).toContain("Independent change.");
        expect(workspace.snapshot()).toEqual({
          ...before,
          "axm.lock": expect.stringMatching(/^file:/),
          [path.join(".axm", "projection-containers.json")]: expect.stringMatching(/^file:/),
          [path.join(skill, "skill.json")]: expect.stringMatching(/^file:/),
          [body]: expect.stringMatching(/^file:/),
        });
        expect(failed.units).toMatchObject([
          { id: "skill:review", state: "committed" },
          { id: "knowledge:notes", state: "unchanged" },
          { id: "@acme/packs/kit", state: "failed" },
        ]);
      }
      // A duplicate render can be invisible in both final bytes and file writes.
      const renders: Array<Array<string>> = [];
      const manager = yield* RuleManager;
      const retry = yield* run.pipe(
        Effect.provideService(RuleManager, {
          ...manager,
          observedProjectionPlans: (options, use) =>
            manager.observedProjectionPlans(options, (observed) => {
              if (options?.nativeInsertionEligibleNames !== undefined)
                renders.push([...options.nativeInsertionEligibleNames].sort());
              return use(observed);
            }),
        }),
      );
      expect(renders).toEqual([[...members].sort()]);
      expect(deriveOperationOutcome(retry)).toBe("applied");
      expect(writes).toEqual([true, true]);
      const instructions = workspace.readFile("AGENTS.md");
      expect(instructions).toContain(retained);
      for (const name of members) expect(instructions).toContain(`Guidance for ${name}`);
      expect(instructions).not.toContain("Guidance for old");
      const failure = failed.units.find((unit) => unit.state === "failed");
      expect(failure?.error?.detail).toContain("AGENTS.md");
    });
    return workspace
      .provide(scenario)
      .pipe(
        Effect.provide(Layer.provideMerge(fault, NodeServices.layer)),
        Effect.ensuring(Effect.sync(cleanup)),
      );
  },
);
