/**
 * Acquisitions one caller shares across the source operations it makes.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import { NetworkDisabled } from "@agentxm/host-primitives";
import * as Context from "effect/Context";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Scope from "effect/Scope";

import { makeWorkspaceObservation } from "../operations/index.js";
import { selectedGitTransportFingerprint } from "../acquisition/index.js";

/**
 * Values acquired once per key. Only successful acquisitions are shared: the
 * first request for a key runs `attempt`, and a waiter whose awaited attempt
 * failed or was interrupted runs its own `retry` without coalescing, so
 * waiters retry concurrently and every failure belongs to the attempt that
 * met it. Completion publishes the shared value before delivering interruption.
 */
export const coalesceSuccessful = <V>() => {
  const attempts = new Map<string, Deferred.Deferred<Option.Option<V>>>();
  return <E, R>(
    key: string,
    attempt: Effect.Effect<V, E, R>,
    retry: Effect.Effect<V, E, R>,
  ): Effect.Effect<V, E, R> =>
    Effect.uninterruptibleMask((restore) =>
      Effect.suspend((): Effect.Effect<V, E, R> => {
        const pending = attempts.get(key);
        if (pending !== undefined)
          return restore(
            Deferred.await(pending).pipe(
              Effect.flatMap(
                Option.match({
                  onNone: () => retry,
                  onSome: (value) => Effect.succeed(value),
                }),
              ),
            ),
          );
        const own = Deferred.makeUnsafe<Option.Option<V>>();
        attempts.set(key, own);
        return restore(attempt).pipe(
          Effect.onExit((exit) =>
            Effect.suspend(() => {
              if (exit._tag === "Success") return Deferred.succeed(own, Option.some(exit.value));
              attempts.delete(key);
              return Deferred.succeed(own, Option.none());
            }),
          ),
        );
      }),
    );
};

/**
 * Directories acquired once per key in `scope`. Only successful acquisitions
 * are shared: a waiter whose awaited attempt failed or was interrupted makes
 * its own attempt without coalescing, so waiters retry concurrently and every
 * failure belongs to the attempt that met it.
 */
export const sharedAcquisitions = <A>(scope: Scope.Scope) => {
  const coalesce = coalesceSuccessful<A>();
  return <E, R>(key: string, acquire: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => {
    const owned = Effect.provideService(acquire, Scope.Scope, scope);
    return coalesce(key, owned, owned);
  };
};

/**
 * Accepted source content one caller shares across the fetches it makes.
 *
 * While a caller provides this service, a fetch of accepted content keyed by
 * exactly the same immutable input (a Git commit of one clone URL under one
 * transport context, or one digest-pinned HTTP artifact snapshot) retrieves
 * it once and hands every later fetch of that input the same read-only
 * directory; each fetch still checks and selects its own package within it.
 * Only successful retrievals are shared, as with discovery checkouts.
 * Discovery never uses it.
 *
 * @experimental This API is unstable and may change without notice.
 */
export class AcceptedSourceAcquisitions extends Context.Service<
  AcceptedSourceAcquisitions,
  {
    readonly acquire: <E, R>(
      key: string,
      acquire: Effect.Effect<string, E, R>,
    ) => Effect.Effect<string, E, R>;
  }
>()("@agentxm/workspace-kernel/sources/providers/git/AcceptedSourceAcquisitions") {}

/**
 * Run `self` with accepted source content shared across its fetches. Shared
 * content is retrieved in the scope `self` runs in and released with it, as
 * each fetch's own content would be; the record of what was retrieved ends
 * with `self`.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const withSharedAcceptedSourceAcquisitions = <A, E, R>(
  self: Effect.Effect<A, E, R>,
): Effect.Effect<A, E, Exclude<R, AcceptedSourceAcquisitions> | Scope.Scope> =>
  Effect.provideServiceEffect(
    self,
    AcceptedSourceAcquisitions,
    Effect.gen(function* () {
      return { acquire: sharedAcquisitions<string>(yield* Scope.Scope) };
    }),
  );

/** A remote's advertised default commit, branch tips and tag names. */
export interface GitRemoteRefs {
  readonly head?: string;
  readonly branches: Readonly<Record<string, string>>;
  readonly tags: ReadonlyArray<string>;
}

// Failed transport attempts belong to each caller. Only a successful remote advertisement
// is reusable, and only until the selected workspace segment is retired.
const remoteListings = makeWorkspaceObservation<
  ReturnType<typeof coalesceSuccessful<GitRemoteRefs>>,
  never,
  void
>("documents");

export const observeGitRemoteRefs = <E, R>(
  url: string,
  directory: string,
  acquire: Effect.Effect<GitRemoteRefs, E, R>,
) =>
  Effect.gen(function* () {
    if (yield* NetworkDisabled) return yield* acquire;
    const list = yield* remoteListings(
      undefined,
      Effect.sync(() => coalesceSuccessful<GitRemoteRefs>()),
    );
    return yield* list(
      JSON.stringify([url, directory, yield* selectedGitTransportFingerprint]),
      acquire,
      acquire,
    );
  });
