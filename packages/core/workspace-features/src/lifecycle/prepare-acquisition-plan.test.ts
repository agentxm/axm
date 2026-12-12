import * as nodePath from "node:path";
import * as fs from "node:fs";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome, type Plan } from "@agentxm/workspace-kernel/operations";
import { registryBindingProposal } from "@agentxm/workspace-kernel/resolution";
import {
  acceptedLockedResolutionRef,
  LockfileParseError,
  LockfileReader,
  prepareWorkspaceRead,
} from "@agentxm/workspace-kernel/workspace-state";

import {
  applyInstallAcceptingExecutionChanges,
  fileRegistryPackagePath,
  installRequest,
  makeInstallWorld,
} from "../testing/install-world.js";
import { prepareAcquisitionPlan } from "./prepare-acquisition-plan.js";

const HOOK = "guard";
const OTHER_HOOK = "audit";

/** A workspace that accepted the named Hooks from its file Registry. */
const acceptedHooks = (cleanups: Array<() => void>, names: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    const world = makeInstallWorld();
    cleanups.push(world.cleanup);
    for (const name of names) {
      world.registry.writeHook(name, [{ version: "1.0.0" }]);
      const installed = yield* world.workspace.provide(
        applyInstallAcceptingExecutionChanges(
          installRequest({
            type: "hook",
            subject: { kind: "source", source: `@acme/hooks/${name}` },
          }),
        ),
      );
      expect(deriveOperationOutcome(installed)).toBe("applied");
    }
    return world;
  });

/** A ready step of `target` that does whatever `fields` declare. */
const hookStep = (
  target: string,
  fields: Omit<
    Extract<Plan["jobs"][number]["steps"][number], { readiness: "ready" }>,
    "readiness" | "label" | "run"
  >,
): Plan["jobs"][number]["steps"][number] => ({
  readiness: "ready",
  label: `Update ${target}`,
  ...fields,
  run: Effect.succeed({ result: "success", message: "Updated" }),
});

const planOf = (steps: Plan["jobs"][number]["steps"]): Plan => ({
  _tag: "Plan",
  name: "Update extensions",
  description: Option.none(),
  jobs: [{ concurrency: 1, steps }],
});

describe("Acquisition reuse of accepted Registry content", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("reports another Hook's unreadable accepted row to publisher trust", () =>
    Effect.gen(function* () {
      const world = yield* acceptedHooks(cleanups, [HOOK, OTHER_HOOK]);

      // The second Hook only proposes its accepted publisher binding, and its
      // accepted row cannot be read in the settlement.
      const plan = yield* world.workspace.provide(
        prepareWorkspaceRead(
          Effect.gen(function* () {
            const hook = yield* acceptedLockedResolutionRef({ type: "hook", name: HOOK });
            const other = yield* acceptedLockedResolutionRef({ type: "hook", name: OTHER_HOOK });
            if (Option.isNone(hook) || Option.isNone(other))
              throw new Error("Both Hooks should be accepted");
            const registryBinding = registryBindingProposal(other.value);
            if (registryBinding === undefined) throw new Error("Expected a Registry binding");
            return yield* prepareAcquisitionPlan(
              planOf([
                hookStep(HOOK, { acquisitionRefs: [hook.value] }),
                hookStep(OTHER_HOOK, { acquisitionRefs: [], registryBinding }),
              ]),
              false,
            ).pipe(
              Effect.updateService(LockfileReader, (reader) => ({
                ...reader,
                acceptedEntry: (type, name) =>
                  type === "hook" && name === OTHER_HOOK
                    ? Effect.fail(
                        new LockfileParseError({ path: "axm.lock", raw: "", cause: "unreadable" }),
                      )
                    : reader.acceptedEntry(type, name),
              })),
            );
          }),
          "documents",
        ),
      );

      expect(plan.riskConditions).toEqual([
        expect.objectContaining({ level: "blocked", id: "accepted-resolution-unreadable" }),
      ]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("preserves and reports a changed accepted package before proposing replacement", () =>
    Effect.gen(function* () {
      const world = yield* acceptedHooks(cleanups, [HOOK]);
      const canonical = nodePath.join(
        world.workspace.root,
        fileRegistryPackagePath(world.registry, "hooks", HOOK),
      );
      fs.writeFileSync(nodePath.join(canonical, "drift.txt"), "Local drift.\n");

      const settled = yield* world.workspace.provide(
        prepareWorkspaceRead(
          Effect.gen(function* () {
            const accepted = yield* acceptedLockedResolutionRef({ type: "hook", name: HOOK });
            if (Option.isNone(accepted)) throw new Error("The Hook was not accepted");
            const plan = yield* prepareAcquisitionPlan(
              planOf([hookStep(HOOK, { acquisitionRefs: [accepted.value] })]),
              false,
            );
            return plan;
          }),
          "documents",
        ),
      );

      const step = settled.jobs[0]?.steps[0];
      expect(step?.readiness).toEqual("error");
      expect(step?.readiness === "error" ? step.errorMessage : "").toContain(canonical);
      expect(fs.readFileSync(nodePath.join(canonical, "drift.txt"), "utf8")).toBe("Local drift.\n");
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});

describe("Instruction readiness of planned and settled steps", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("refuses a planned instruction writer but not a step planned settled", () =>
    Effect.gen(function* () {
      const world = makeInstallWorld({
        settings: { agents: ["claude-code", "codex"], instructionFiles: { fileName: "AGENTS.md" } },
      });
      cleanups.push(world.cleanup);
      world.registry.writeRule("style", [{ version: "1.0.0", body: "Guidance." }]);
      yield* world.workspace.provide(
        applyInstallAcceptingExecutionChanges(
          installRequest({
            type: "rule",
            subject: { kind: "source", source: "@acme/rules/style" },
          }),
        ),
      );
      // A file AXM did not write where the instruction alias belongs.
      const alias = nodePath.join(world.workspace.root, "CLAUDE.md");
      fs.unlinkSync(alias);
      fs.writeFileSync(alias, "Foreign instructions.\n");
      const ruleStep = (
        name: string,
        fields: { readonly settled?: true },
      ): Plan["jobs"][number]["steps"][number] => ({
        key: `unit:${name}`,
        subjects: [{ type: "rule", name }],
        readiness: "ready",
        label: name,
        ...fields,
        run: Effect.succeed({ result: "success", message: "Kept", disposition: "unchanged" }),
      });

      const plan = yield* world.workspace.provide(
        prepareWorkspaceRead(
          prepareAcquisitionPlan(
            planOf([ruleStep("style", { settled: true }), ruleStep("naming", {})]),
            false,
          ),
          "documents",
        ),
      );

      expect(
        plan.jobs.flatMap((job) => job.steps.map((step) => [step.key, step.readiness])),
      ).toEqual([
        ["unit:style", "ready"],
        ["unit:naming", "error"],
      ]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
