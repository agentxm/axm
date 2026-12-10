/** In-process exclusion for file mutations shared by one invocation. */

import * as Context from "effect/Context";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as RcMap from "effect/RcMap";
import * as Semaphore from "effect/Semaphore";
import type { NativeContainerAdmission } from "../locations/index.js";
import { selectWorkspaceFileLock, underWorkspaceFileGrant } from "./context.js";
import type { WorkspaceSnapshotError } from "./errors.js";

export interface WorkspaceFileWriteLocksService {
  /** Serialize the entire read/modify/write while preserving the caller's context. */
  readonly withLock: <A, E, R>(
    target: string,
    effect:
      | Effect.Effect<A, E, R>
      | ((admission: NativeContainerAdmission | undefined) => Effect.Effect<A, E, R>),
  ) => Effect.Effect<A, E | WorkspaceSnapshotError, R>;
}

/** Provide once across all workspace graphs that share an invocation. */
export class WorkspaceFileWriteLocks extends Context.Service<
  WorkspaceFileWriteLocks,
  WorkspaceFileWriteLocksService
>()("@agentxm/workspace-kernel/settlement/WorkspaceFileWriteLocks") {}

export const makeWorkspaceFileWriteLocks = Effect.gen(function* () {
  const path = yield* Path.Path;
  const fs = yield* FileSystem.FileSystem;
  // Zero idle retention: semaphores cost nothing to reconnect. Keys exist only
  // while writers or waiters borrow them, never for previously visited paths.
  const locks = yield* RcMap.make({ lookup: (_key: string) => Semaphore.make(1) });
  const withLock: WorkspaceFileWriteLocksService["withLock"] = (target, effect) =>
    Effect.scoped(
      Effect.gen(function* () {
        // Borrow before waiting so the last active writer cannot evict a key
        // while another writer is still waiting for its permit.
        const { physical, confirm } = yield* selectWorkspaceFileLock(target, fs, path);
        const semaphore = yield* RcMap.get(locks, physical);
        return yield* Effect.uninterruptibleMask((restore) =>
          Effect.gen(function* () {
            const span = yield* Effect.makeSpan("axm.wait.file-lock");
            const end = (exit: Exit.Exit<unknown, unknown>) =>
              Effect.gen(function* () {
                if (span.status._tag === "Ended") return;
                span.end(yield* Clock.currentTimeNanos, exit);
              });
            const admitted = semaphore.withPermits(1)(
              end(Exit.void).pipe(
                Effect.andThen(confirm),
                Effect.flatMap((entry) =>
                  underWorkspaceFileGrant(
                    entry,
                    typeof effect === "function" ? effect(entry) : effect,
                  ),
                ),
              ),
            );
            return yield* Effect.onExit(restore(admitted), end);
          }),
        );
      }),
    ).pipe(Effect.withSpan("axm.native.file-lock"));
  return { service: WorkspaceFileWriteLocks.of({ withLock }), retainedPaths: RcMap.keys(locks) };
});
