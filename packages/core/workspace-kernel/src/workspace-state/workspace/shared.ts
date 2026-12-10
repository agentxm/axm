/**
 * State shared by the narrow workspace services of one workspace lifetime:
 * the in-process mutation mutex every writer serializes on. Provided by the live composition; not part of the public API.
 */

import * as ServiceMap from "effect/Context";
import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Semaphore from "effect/Semaphore";
import { beginWorkspaceDocumentWrite, type WorkspaceDocumentsService } from "./documents.js";
import * as Schema from "effect/Schema";
import { SettingsSchema, type Settings } from "../desired/settings/schema.js";
import type { WorkspaceLocationService } from "./location.js";

export interface WorkspaceStateSharedService {
  /** Serializes every settings and lockfile mutation of one runtime. */
  readonly mutex: Semaphore.Semaphore;
}

export class WorkspaceStateShared extends ServiceMap.Service<
  WorkspaceStateShared,
  WorkspaceStateSharedService
>()("@agentxm/workspace-kernel/workspace-state/WorkspaceStateShared") {}

/** Attribute admission separately while leaving permit lifetime and interruption to Effect. */
export const withWorkspaceStateWrite =
  (mutex: Semaphore.Semaphore, owner: "settings" | "desired-state" | "accepted-resolution") =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.uninterruptibleMask((restore) =>
      Effect.gen(function* () {
        const span = yield* Effect.makeSpan("axm.wait.document-writer", {
          attributes: { "axm.wait.owner": owner },
        });
        const end = (exit: Exit.Exit<unknown, unknown>) =>
          Effect.gen(function* () {
            if (span.status._tag === "Ended") return;
            span.end(yield* Clock.currentTimeNanos, exit);
          });
        const admitted = mutex.withPermits(1)(
          end(Exit.void).pipe(Effect.andThen(beginWorkspaceDocumentWrite), Effect.andThen(effect)),
        );
        return yield* Effect.onExit(restore(admitted), end);
      }),
    );

export const makeWorkspaceStateShared: Effect.Effect<WorkspaceStateSharedService> = Effect.gen(
  function* () {
    return {
      mutex: yield* Semaphore.make(1),
    };
  },
);

const equivalentSettings = Schema.toEquivalence(SettingsSchema);

/** A writer compares its admitted settings before asking the storage adapter to publish.
 * Startup may have supplied settings for an absent file, in which case publication still runs.
 */
export const publishSettingsChange =
  (location: WorkspaceLocationService, documents: WorkspaceDocumentsService) =>
  (base: Settings, next: Settings, options?: { readonly roundTrip?: boolean }) =>
    location.initialSettings === undefined && equivalentSettings(base, next)
      ? Effect.void
      : documents.writeSettings(next, options);
