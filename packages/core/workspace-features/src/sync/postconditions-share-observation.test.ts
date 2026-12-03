/**
 * Post-write verification outcomes inside a closure.
 *
 * A closure verifies its native outputs after its last write. A required
 * output another writer changes after the write is refused and retained, and
 * a required native file that cannot be read back fails the closure and
 * restores it. These run real managers over a real temporary workspace.
 */
import * as fs from "node:fs";
import * as nodePath from "node:path";

import { CurrentWorkObserver } from "@agentxm/host-primitives/work-observation";
import * as Effect from "effect/Effect";
import type * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as PlatformError from "effect/PlatformError";
import * as Tracer from "effect/Tracer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";

import { applyPlanExecution } from "@agentxm/workspace-kernel/operations";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { SyncWorkspace } from "./sync-workspace.js";
import { makeSyncFixture, syncRequest, type SyncFixture } from "../testing/sync-fixture.js";
import { writeLocalHookPackage, writeLocalSkillPackage } from "../testing/local-packages.js";

const parentOf = (span: Tracer.AnySpan): Tracer.AnySpan | undefined =>
  span._tag === "Span" ? Option.getOrUndefined(span.parent) : undefined;

const operationPhase = (span: Tracer.AnySpan | undefined) => {
  for (let current = span; current !== undefined; current = parentOf(current))
    if (current instanceof Tracer.NativeSpan && current.name === "axm.operation.phase")
      return String(current.attributes.get("axm.operation.phase"));
  return "none";
};

/**
 * One observed invocation: test interventions at span boundaries, and a
 * workspace `FileSystem` whose reads the test can mark unreadable.
 */
const makeObservation = () => {
  const hooks: {
    started?: (span: Tracer.NativeSpan) => void;
    ended?: (span: Tracer.NativeSpan) => void;
    failRead?: (path: string) => boolean;
  } = {};
  class ObservedSpan extends Tracer.NativeSpan {
    override end(endTime: bigint, exit: Exit.Exit<unknown, unknown>) {
      const open = this.status._tag === "Started";
      super.end(endTime, exit);
      if (open) hooks.ended?.(this);
    }
  }
  const tracer = Tracer.make({
    span(options) {
      const span = new ObservedSpan(options);
      hooks.started?.(span);
      return span;
    },
  });
  const fileSystemLayer = Layer.effect(
    FileSystem.FileSystem,
    Effect.gen(function* () {
      const base = yield* FileSystem.FileSystem;
      // A read the test marks unreadable fails as the platform reports a denied read.
      return FileSystem.make({
        ...base,
        readFile: (path) =>
          Effect.suspend(() =>
            hooks.failRead?.(path) === true
              ? Effect.fail(
                  PlatformError.systemError({
                    _tag: "PermissionDenied",
                    module: "FileSystem",
                    method: "readFile",
                    pathOrDescriptor: path,
                  }),
                )
              : base.readFile(path),
          ),
      });
    }),
  ).pipe(Layer.provide(NodeServices.layer));
  const observed = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.withTracer(tracer),
      Effect.withTracerEnabled(true),
      // Operation phases and manager checks are spanned only while work is observed.
      Effect.provideService(CurrentWorkObserver, {
        record: () => undefined,
        detailSelected: () => false,
      }),
    );
  return { hooks, fileSystemLayer, observed };
};

type Observation = ReturnType<typeof makeObservation>;

const provideObserved =
  (observation: Observation) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    // The observed file system replaces the platform one beneath every fixture layer.
    effect.pipe(Effect.provide(Layer.merge(NodeServices.layer, observation.fileSystemLayer)));

const describeOutcome = (result: {
  readonly units: ReadonlyArray<{
    readonly id: string;
    readonly state: string;
    readonly disposition?: string;
    readonly error?: { readonly category: string; readonly detail: string };
  }>;
  readonly failure?: { readonly category: string; readonly detail: string };
}) => ({
  units: result.units.map((unit) => ({
    id: unit.id,
    state: unit.state,
    ...(unit.disposition === undefined ? {} : { disposition: unit.disposition }),
    ...(unit.error === undefined
      ? {}
      : { category: unit.error.category, detail: unit.error.detail }),
  })),
  ...(result.failure === undefined
    ? {}
    : { failure: { category: result.failure.category, detail: result.failure.detail } }),
});

describe("Post-write verification outcomes", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("refuses a required native output replaced after the write", () => {
    const workspace: SyncFixture = makeSyncFixture({
      settings: { owner: "@acme", agents: ["claude-code"], skills: { review: "./vendor/review" } },
    });
    cleanups.push(workspace.cleanup);
    writeLocalSkillPackage(workspace.root, { name: "review" });
    const observation = makeObservation();
    const native = nodePath.join(workspace.root, ".claude", "skills", "review");
    let replaced = false;
    observation.hooks.ended = (span) => {
      if (replaced || span.name !== "SkillManager.isInstalled") return;
      if (operationPhase(span) !== "apply") return;
      replaced = true;
      const target = fs.realpathSync(native);
      fs.rmSync(native);
      fs.cpSync(target, native, { recursive: true });
      fs.appendFileSync(nodePath.join(native, "SKILL.md"), "Foreign edit.\n");
    };
    return Effect.gen(function* () {
      const result = yield* workspace.provide(
        observation.observed(
          Effect.gen(function* () {
            const candidate = yield* SyncWorkspace.prepare(syncRequest());
            if (candidate._tag === "AlreadyReconciled") throw new Error("Expected a restore plan");
            return yield* SyncWorkspace.previewOrApply(candidate, preapprovedPlanExecution);
          }),
        ),
      );
      const detail = `Required native output does not match desired content after reconciliation: ${native}`;
      expect(describeOutcome(result)).toEqual({
        units: [
          {
            id: "skill:review",
            state: "failed",
            disposition: "retained",
            category: "conflict",
            detail,
          },
        ],
        failure: { category: "conflict", detail: `${detail} (conflict)` },
      });
      expect(workspace.readFile(".claude/skills/review/SKILL.md")).toContain("Foreign edit.");
    }).pipe(provideObserved(observation));
  });

  it.effect("reports an unreadable required native file and restores the closure", () => {
    const workspace = makeSyncFixture({
      settings: { owner: "@acme", agents: ["claude-code"], hooks: { audit: "./vendor/audit" } },
    });
    cleanups.push(workspace.cleanup);
    writeLocalHookPackage(workspace.root, { name: "audit" });
    const observation = makeObservation();
    const nativeSettings = nodePath.join(workspace.root, ".claude", "settings.json");
    // Fail every read of the shared hook file from the closure's final
    // evidence read until restoration begins.
    let unreadable: boolean | undefined;
    observation.hooks.started = (span) => {
      if (operationPhase(span) !== "apply") return;
      if (span.name === "Hook.readEvidence" && unreadable === undefined) unreadable = true;
      if (span.name === "axm.rollback.restore") unreadable = false;
    };
    observation.hooks.failRead = (path) => unreadable === true && path === nativeSettings;
    return Effect.gen(function* () {
      const before = workspace.snapshot();
      const result = yield* workspace.provide(
        observation.observed(
          Effect.gen(function* () {
            const candidate = yield* SyncWorkspace.prepare(syncRequest());
            if (candidate._tag === "AlreadyReconciled") throw new Error("Expected a restore plan");
            return yield* SyncWorkspace.previewOrApply(
              candidate,
              applyPlanExecution({
                approval: "preapproved",
                acceptedPolicies: new Set(["accept-execution-changes"]),
                recovery: { command: ["sync"], arguments: [] },
              }),
            );
          }),
        ),
      );
      const detail = "Cannot verify final native output postconditions";
      expect(describeOutcome(result)).toEqual({
        units: [
          {
            id: expect.stringContaining("managed hook projections"),
            state: "failed",
            disposition: "restored",
            category: "conflict",
            detail,
          },
        ],
        failure: { category: "conflict", detail: `${detail} (conflict)` },
      });
      expect(workspace.snapshot()).toEqual(before);
    }).pipe(provideObserved(observation));
  });
});
