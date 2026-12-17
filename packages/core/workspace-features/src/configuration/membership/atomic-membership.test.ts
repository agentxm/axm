import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { NativeLocationOutcome } from "@agentxm/workspace-kernel/locations";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import { applyPlan } from "@agentxm/workspace-kernel/planning";
import {
  type JobStepResult,
  type Plan,
  type PlannedJobStep,
  StepFailure,
} from "@agentxm/workspace-kernel/operations";
import { ConfiguredAgentOutcomesProviderTest } from "@agentxm/workspace-kernel/workspace-state/testing";
import { SettingsWriter } from "@agentxm/workspace-kernel/workspace-state";
import {
  protectCreatedAncestors,
  protectWorkspacePath,
  recordFootprint,
} from "@agentxm/workspace-kernel/settlement";
import { WorkspaceLayerTest } from "@agentxm/workspace-kernel/workspace-state/testing";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Layer from "effect/Layer";
import { WorkspaceFileWriteLocksLive } from "@agentxm/workspace-kernel/settlement/live";
import * as Option from "effect/Option";
import { makeAtomicMembershipSteps } from "./atomic-membership.js";
import { testToStepFailure, writeMinimalWorkspace } from "../test-helpers.js";

const writeWorkspace = (root: string, agents: ReadonlyArray<string>) => {
  writeMinimalWorkspace(root, agents);
};

const decodeAgents = (document: string): ReadonlyArray<string> => {
  const parsed: unknown = JSON.parse(document);
  if (typeof parsed !== "object" || parsed === null || !("agents" in parsed)) return [];
  return Array.isArray(parsed.agents)
    ? parsed.agents.filter((agent): agent is string => typeof agent === "string")
    : [];
};

const readAgents = (root: string) =>
  decodeAgents(fs.readFileSync(path.join(root, "axm.json"), "utf8"));

// The atomic steps carry the transaction requirements the shared transition
// needs; the helper keeps them in the plan so the provided layer discharges
// them at the boundary.
const plan = <Requirements>(
  steps: ReadonlyArray<PlannedJobStep<Requirements>>,
): Plan<Requirements> => ({
  _tag: "Plan",
  name: "Change coding agents",
  description: Option.none(),
  jobs: [{ concurrency: 1, executionPolicy: "best-effort", steps }],
});

describe("makeAtomicMembershipSteps", () => {
  it.effect.each([
    { kind: "add" as const, missingOutput: false },
    { kind: "remove" as const, missingOutput: false },
    { kind: "add" as const, missingOutput: true },
    { kind: "remove" as const, missingOutput: true },
  ])(
    "reads settled membership once with conditional native validation ($kind, missing output $missingOutput)",
    ({ kind, missingOutput }) =>
      Effect.gen(function* () {
        const live = yield* FileSystem.FileSystem;
        const root = yield* live.realPath(yield* live.makeTempDirectoryScoped());
        const before = kind === "add" ? [] : ["cursor"];
        const after = kind === "add" ? ["cursor"] : [];
        writeWorkspace(root, before);
        const settingsPath = path.join(root, "axm.json");
        let written = false;
        let preparing = false;
        const admitted: Array<ReadonlyArray<string>> = [];
        const readbacks: Array<ReadonlyArray<string>> = [];
        const observed = FileSystem.make({
          ...live,
          readFile: (file) =>
            live.readFile(file).pipe(
              Effect.tap((bytes) =>
                Effect.sync(() => {
                  if (preparing && file === settingsPath)
                    admitted.push(decodeAgents(new TextDecoder().decode(bytes)));
                  if (written && file === settingsPath)
                    readbacks.push(decodeAgents(new TextDecoder().decode(bytes)));
                }),
              ),
            ),
        });
        const workspace = WorkspaceLayerTest({
          scope: "project",
          projectRoot: decodeAbsolutePathSync(root),
        }).pipe(Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, observed)));
        const absent: NativeLocationOutcome = {
          scope: "project",
          address: { kind: "entry", path: path.join(root, "missing") },
          ownership: "declared",
          configuredConsumers: ["cursor"],
          state: "created",
          aliases: [],
          availability: [],
          potentialReaders: [],
          policyReasons: [],
        };
        const artifact = {
          change: "created" as const,
          path: absent.address.path,
          scope: "project" as const,
          nativeLocations: [absent],
        };
        const result = yield* Effect.gen(function* () {
          const settings = yield* SettingsWriter;
          const change =
            kind === "add"
              ? settings.addConfiguredAgent("cursor")
              : settings.removeConfiguredAgent("cursor");
          const atomic = yield* makeAtomicMembershipSteps({
            transition: { kind, agentIds: ["cursor"] },
            steps: [
              {
                readiness: "ready",
                proposal: "updated",
                label: "Change cursor membership",
                run: Effect.sync(() => {
                  preparing = false;
                }).pipe(
                  Effect.andThen(change),
                  Effect.mapError(testToStepFailure),
                  Effect.map((): JobStepResult => {
                    written = true;
                    return {
                      result: "success",
                      message: "Changed",
                      ...(missingOutput ? { artifact } : { disposition: "committed" as const }),
                    };
                  }),
                ),
              },
            ],
          });
          preparing = true;
          return yield* applyPlan(plan(atomic));
        }).pipe(Effect.provide(Layer.merge(workspace, ConfiguredAgentOutcomesProviderTest)));
        // The durable rollback snapshot and the admitted membership/graph/native decision each
        // observe the unchanged settings once before the step touches them.
        expect(admitted).toEqual([before, before]);
        // On refusal settlement separately verifies the postimage it owns and the restored preimage.
        expect(readbacks).toEqual(missingOutput ? [after, after, before] : [after]);
        expect(result.jobs[0]?.steps[0]?.result.result).toBe(missingOutput ? "error" : "success");
        expect(readAgents(root)).toEqual(missingOutput ? before : after);
      }).pipe(
        Effect.scoped,
        Effect.provide(Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest)),
      ),
  );

  it.effect("restores membership and an earlier materialized target after add failure", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "agents-add-transaction-"));
    writeWorkspace(root, []);
    const platform = Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest);
    const workspace = Layer.provide(
      WorkspaceLayerTest({ scope: "project", projectRoot: decodeAbsolutePathSync(root) }),
      platform,
    );

    return Effect.gen(function* () {
      const settingsWriter = yield* SettingsWriter;
      const effectFs = yield* FileSystem.FileSystem;
      const effectPath = yield* Path.Path;
      const target = path.join(root, ".cursor", "skills", "review");
      const steps: ReadonlyArray<PlannedJobStep> = [
        {
          label: "Add cursor",
          proposal: "updated",
          readiness: "ready",
          run: settingsWriter.addConfiguredAgent("cursor").pipe(
            Effect.mapError(testToStepFailure),
            Effect.as({
              result: "success",
              message: "Configured cursor",
              disposition: "committed",
            } satisfies JobStepResult),
          ),
        },
        {
          label: "Materialize review skill",
          proposal: "created",
          readiness: "ready",
          run: Effect.gen(function* () {
            yield* protectCreatedAncestors(effectFs, effectPath, path.dirname(target));
            yield* protectWorkspacePath(target);
            yield* effectFs.makeDirectory(target, { recursive: true });
            yield* effectFs.writeFileString(path.join(target, "SKILL.md"), "managed\n");
            yield* recordFootprint({ path: target, change: "created" });
            return yield* new StepFailure({
              category: "internal",
              detail: "Injected materialization failure",
            });
          }).pipe(
            Effect.mapError((cause) =>
              cause instanceof StepFailure
                ? cause
                : new StepFailure({
                    category: "internal",
                    detail: "Injected materialization write failed",
                    cause,
                  }),
            ),
          ),
        },
      ];
      const atomic = yield* makeAtomicMembershipSteps({
        steps,
        transition: { kind: "add", agentIds: ["cursor"] },
      });

      const result = yield* applyPlan(plan(atomic));

      expect(result.jobs[0]?.steps.map((step) => step.result.result)).toEqual(["error", "error"]);
      expect(readAgents(root)).toEqual([]);
      expect(fs.existsSync(target)).toBe(false);
    }).pipe(
      Effect.provide(Layer.mergeAll(platform, workspace, ConfiguredAgentOutcomesProviderTest)),
      Effect.ensuring(Effect.sync(() => fs.rmSync(root, { recursive: true, force: true }))),
    );
  });
});
