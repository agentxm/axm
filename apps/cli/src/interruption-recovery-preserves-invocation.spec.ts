import { afterEach, describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Option from "effect/Option";
import { defineSpecification } from "@agentxm/specification-metadata";
import { recordOperationJournal } from "@agentxm/workspace-kernel/operations";
import { makeInstallPlanInvocation } from "./root/shared/confirmation-recovery.js";
import { withOperationLifecycle } from "./operation-lifecycle.js";
import { directoryFlag } from "./cli-flags/index.js";
import { CommandRoute } from "./cli-runtime/command-route.js";
import { makeSpecWorkspace } from "./test-support/install-harness.js";

export const specification = defineSpecification({
  requirement: "cli/interruption-recovery-preserves-invocation",
  title: "Interruption recovery preserves the classified invocation",
  statement:
    "AXM shall offer the original command after an interruption during acquisition for an apply, advise checking the workspace before retrying when settlement is unknown, preserve the classified invocation's arguments and scope in every interruption recovery, and omit the command whenever any argument cannot be safely rendered.",
  class: "functional",
  role: "experience",
  goals: ["machine-automation", "actionable-diagnostics"],
  boundary: "memory",
  boundaryRationale:
    "The production lifecycle and plan-invocation helpers run under interruption with a recorded journal and screen; the journal models already-started work, not actual package installation.",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

describe("Interruption recovery", () => {
  for (const row of [
    {
      phase: "acquisition",
      source: "./packages/review notes",
      expected:
        "axm install --directory '/work/review space' --scope user --non-interactive --yes './packages/review notes'",
    },
    {
      phase: "apply",
      source: "./packages/review notes",
      expected:
        "axm install --directory '/work/review space' --scope user --non-interactive --yes './packages/review notes'",
    },
    {
      phase: "acquisition",
      source: "https://example.test/archive.zip?token=private-value",
      expected: undefined,
    },
    {
      phase: "apply",
      source: "https://example.test/archive.zip?token=private-value",
      expected: undefined,
    },
  ] as const) {
    it.effect(
      row.expected === undefined
        ? `withholds a command containing a protected locator during ${row.phase}`
        : `retains source selection, quoting, explicit approval, and user scope during ${row.phase}`,
      () =>
        Effect.gen(function* () {
          const workspace = makeSpecWorkspace({ scope: "user", userSettings: {} });
          cleanups.push(workspace.cleanup);
          const started = yield* Deferred.make<void>();
          const body = Effect.gen(function* () {
            yield* makeInstallPlanInvocation({ preview: false, yes: true }, [row.source]).pipe(
              Effect.provideService(directoryFlag, Option.some("/work/review space")),
            );
            yield* recordOperationJournal({
              name: "Install extensions",
              description: Option.none(),
              mode: "apply",
              atomicity: { declared: "non-rollbackable", applied: "non-rollbackable" },
              plannedUnits: [{ id: "skill:review", label: "review", state: "ready" }],
              phase: row.phase,
              startedUnitIds: row.phase === "apply" ? ["skill:review"] : [],
              completedSteps: [],
              restoresOnFailure: false,
            });
            yield* Deferred.succeed(started, undefined);
            return yield* Effect.never;
          });
          const fiber = yield* withOperationLifecycle(
            { mode: "apply", planName: "Install extensions" },
            body,
          ).pipe(
            Effect.provideService(CommandRoute, ["install"]),
            workspace.provide,
            Effect.forkChild,
          );
          yield* Deferred.await(started);
          yield* Fiber.interrupt(fiber);
          const output = workspace.rendererState.docs.map((entry) => entry.doc).join("");
          expect(output).toContain(
            row.phase === "apply"
              ? "Check what changed before running the command again"
              : "Run the command again when you're ready",
          );
          if (row.expected !== undefined) expect(output).toContain(row.expected);
          else expect(output).not.toContain("axm install");
          expect(output).not.toContain("private-value");
        }),
    );
  }
});
