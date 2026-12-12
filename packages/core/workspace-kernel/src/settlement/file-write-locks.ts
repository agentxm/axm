/** In-process exclusion for file mutations shared by one invocation. */

import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as RcMap from "effect/RcMap";
import * as Scope from "effect/Scope";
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
>()("@agentxm/workspace-kernel/settlement/file-write-locks/WorkspaceFileWriteLocks") {}

export const makeWorkspaceFileWriteLocks = Effect.gen(function* () {
  const path = yield* Path.Path;
  const fs = yield* FileSystem.FileSystem;
  // Zero idle retention: semaphores cost nothing to reconnect. Keys exist only
  // while writers or waiters borrow them, never for previously visited paths.
  const locks = yield* RcMap.make({ lookup: (_key: string) => Semaphore.make(1) });
  const withLock: WorkspaceFileWriteLocksService["withLock"] = (target, effect) =>
    Effect.scopedWith((lease) =>
      Effect.gen(function* () {
        // Borrow before waiting so the last active writer cannot evict a key
        // while another writer is still waiting for its permit.
        const { physical, confirm } = yield* selectWorkspaceFileLock(target, fs, path);
        // Only the lease ends with this write. The caller still owns the scope of its body.
        const semaphore = yield* RcMap.get(locks, physical).pipe(Scope.provide(lease));
        return yield* Effect.gen(function* () {
          const entry = yield* confirm;
          return yield* underWorkspaceFileGrant(
            entry,
            typeof effect === "function" ? effect(entry) : effect,
          );
        }).pipe(Semaphore.withPermitsTraced(semaphore, 1, "axm.wait.file-lock"));
      }),
    ).pipe(Effect.withSpan("axm.native.file-lock"));
  return { service: WorkspaceFileWriteLocks.of({ withLock }), retainedPaths: RcMap.keys(locks) };
});
