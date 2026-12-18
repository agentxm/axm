import * as nodePath from "node:path";
import * as fs from "node:fs";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import {
  acquisitionRefsForStep,
  deriveOperationOutcome,
  plannedPackageSource,
  type Plan,
} from "@agentxm/workspace-kernel/operations";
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
  fields: Pick<Plan["jobs"][number]["steps"][number], "packageSources" | "exposureRefs">,
): Plan["jobs"][number]["steps"][number] => ({
  readiness: "ready",
  proposal: "updated",
  label: `Update ${target}`,
  ...fields,
  run: Effect.succeed({ result: "success", message: "Updated", disposition: "committed" }),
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

      // Both rows are readable from the lock alone. Only the second Hook's
      // desired-aware lookup fails when checking the publisher.
      const plan = yield* world.workspace.provide(
        prepareWorkspaceRead(
          Effect.gen(function* () {
            const hook = yield* acceptedLockedResolutionRef({ type: "hook", name: HOOK });
            const other = yield* acceptedLockedResolutionRef({ type: "hook", name: OTHER_HOOK });
            if (Option.isNone(hook) || Option.isNone(other))
              throw new Error("Both Hooks should be accepted");
            return yield* prepareAcquisitionPlan(
              planOf([
                hookStep(HOOK, { packageSources: [plannedPackageSource(hook.value)] }),
                hookStep(OTHER_HOOK, {
                  packageSources: [plannedPackageSource(other.value, { acquire: false })],
                }),
              ]),
              false,
            ).pipe(
              Effect.updateService(LockfileReader, (reader) => ({
                ...reader,
                acceptedEntry: (type, name, options) =>
                  type === "hook" && name === OTHER_HOOK && options?.current !== undefined
                    ? Effect.fail(
                        new LockfileParseError({ path: "axm.lock", raw: "", cause: "unreadable" }),
                      )
                    : reader.acceptedEntry(type, name, options),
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

  it.effect("keeps exposure and publisher approval independent of retained bytes", () =>
    Effect.gen(function* () {
      const world = yield* acceptedHooks(cleanups, [HOOK]);
      const plan = yield* world.workspace.provide(
        prepareWorkspaceRead(
          Effect.gen(function* () {
            const accepted = Option.getOrUndefined(
              yield* acceptedLockedResolutionRef({ type: "hook", name: HOOK }),
            );
            if (accepted?.refType !== "registry")
              return expect.unreachable("Missing Registry Hook");
            const changed = { ...accepted, publisherBindingId: "hbnd_replacement" };
            return yield* prepareAcquisitionPlan(
              planOf([
                hookStep(HOOK, {
                  packageSources: [plannedPackageSource(changed, { acquire: false })],
                  exposureRefs: [changed],
                }),
              ]),
              false,
            );
          }),
          "documents",
        ),
      );
      const step = plan.jobs[0]?.steps[0];
      if (!step) return expect.unreachable("Expected a planned Hook");
      expect(acquisitionRefsForStep(step)).toEqual([]);
      expect(step.exposureRefs).toHaveLength(1);
      expect(step.readiness === "warn" ? step.warnings : []).toHaveLength(1);
      expect(plan.riskConditions).toMatchObject([
        { id: "publisher-ownership-change", consent: "interactive-only" },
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
              planOf([hookStep(HOOK, { packageSources: [plannedPackageSource(accepted.value)] })]),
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

describe("Instruction readiness of writers and selection-only steps", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("blocks only the instruction writer when a selection-only step shares the plan", () =>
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
        fields: { readonly selectionOnly?: true },
      ): Plan["jobs"][number]["steps"][number] => ({
        key: `unit:${name}`,
        subjects: [{ type: "rule", name }],
        readiness: "ready",
        proposal: "unchanged",
        label: name,
        ...fields,
        run: Effect.succeed({ result: "success", message: "Kept", disposition: "unchanged" }),
      });

      const plan = yield* world.workspace.provide(
        prepareWorkspaceRead(
          prepareAcquisitionPlan(
            planOf([ruleStep("style", { selectionOnly: true }), ruleStep("naming", {})]),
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
