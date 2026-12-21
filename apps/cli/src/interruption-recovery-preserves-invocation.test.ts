import { afterEach, describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Option from "effect/Option";

import { recordOperationJournal } from "@agentxm/workspace-kernel/operations";
import { makeInstallPlanInvocation } from "./root/shared/confirmation-recovery.js";
import { withOperationLifecycle } from "./operation-lifecycle.js";
import { directoryFlag } from "./cli-flags/index.js";
import { CommandRoute } from "./cli-runtime/command-route.js";
import { makeSpecWorkspace } from "./test-support/install-harness.js";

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
