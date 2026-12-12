import { WorkspaceTransactionScopeLive } from "@agentxm/workspace-kernel/settlement/live";
import * as nodeFs from "node:fs";
import * as os from "node:os";
import * as nodePath from "node:path";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import { TestFlagsLayer } from "./cli-flags/index.js";
import { makeTestScreen } from "./test-support/test-screen.js";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";
import { WorkspaceTransactionScope } from "@agentxm/workspace-kernel/settlement";

import { makeWorkspaceLocationMock } from "./test-support/test-stubs.js";
import { withLiveOperation, withOperationLifecycle } from "./operation-lifecycle.js";
import * as Deferred from "effect/Deferred";
import * as Fiber from "effect/Fiber";
import { observeUnit } from "@agentxm/workspace-kernel/operations";

let tempDir: string;

beforeEach(() => {
  tempDir = nodeFs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-operation-lifecycle-"));
});

afterEach(() => {
  nodeFs.rmSync(tempDir, { recursive: true, force: true });
});

describe("withOperationLifecycle", () => {
  it.effect("an interrupted operation settles exactly once for every observer", () =>
    Effect.gen(function* () {
      const renderer = makeTestScreen({ machine: true });
      const started = yield* Deferred.make<void>();
      const fiber = yield* withLiveOperation(
        { name: "Install skill", mode: "apply" },
        observeUnit(
          { id: "skill:one", label: "one", total: 1 },
          Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never)),
        ),
      ).pipe(Effect.provide(renderer.layer), Effect.forkChild);
      yield* Deferred.await(started);
      yield* Fiber.interrupt(fiber);

      expect(renderer.state.events.filter((event) => event._tag === "OperationSettled")).toEqual([
        expect.objectContaining({ outcome: "interrupted" }),
      ]);
      expect(renderer.state.events.find((event) => event._tag === "UnitResolved")).toMatchObject({
        state: "interrupted",
      });
    }),
  );

  // Lock lifetime is a design invariant, not a contract obligation, so this
  // test carries no obligation ID.
  it.effect("does not hold the workspace transition before the body confirms", () =>
    Effect.gen(function* () {
      const workspaceDir = nodePath.join(tempDir, ".axm");
      const renderer = makeTestScreen({ machine: true });
      // Planning, registry acquisition, preview, and the confirmation
      // decision all run inside the body; holding the workspace transition
      // across them lets a slow download or an open prompt monopolize the
      // workspace. The transition is acquired only after confirmation, for
      // revalidation through apply.
      let heldAtBodyStart: boolean | undefined;
      yield* withOperationLifecycle(
        { mode: "apply", planName: "Update extensions" },
        Effect.gen(function* () {
          const scope = yield* WorkspaceTransactionScope;
          heldAtBodyStart = yield* scope.isHeld;
        }),
      ).pipe(
        Effect.provide(
          Layer.mergeAll(
            renderer.layer,
            TestFlagsLayer({ nonInteractive: true }),
            Layer.effect(WorkspaceLocation, makeWorkspaceLocationMock(workspaceDir)),
            WorkspaceTransactionScopeLive({
              workspaceDir,
              settingsPath: nodePath.join(nodePath.dirname(workspaceDir), "axm.json"),
              lockPath: nodePath.join(nodePath.dirname(workspaceDir), "axm.lock"),
            }),
          ).pipe(Layer.provideMerge(NativePlatformTest)),
        ),
      );
      expect(heldAtBodyStart).toBe(false);
    }),
  );
});
