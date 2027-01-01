import { RegistryRequestAttempt } from "./request-attempt.js";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Ref from "effect/Ref";
import type * as Scope from "effect/Scope";
import * as TestClock from "effect/testing/TestClock";
import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { describe, expect, it } from "@effect/vitest";
import { OperationRequestBudget, makeOperationRequestBudget } from "@agentxm/host-primitives";

import { RegistryClientError } from "./__generated__/registry-client.js";
import { RegistryRequestFailed, type RegistryRequestMetadata } from "./errors.js";
import {
  executeRegistryRequest,
  RegistryRequestObservation,
  type RegistryRetryWait,
  type RegistryRequestPolicy,
  type RegistryRequestReplaySafety,
} from "./request-policy.js";

const request = HttpClientRequest.get("https://registry.agentxm.ai/v1/extensions");
const requestMetadata: RegistryRequestMetadata = {
  service: "registry",
  method: "GET",
  url: "https://registry.agentxm.ai/v1/extensions",
};

const policy = (overrides?: Partial<RegistryRequestPolicy>): RegistryRequestPolicy => ({
  requestTimeout: "10 seconds",
  totalDeadline: "30 seconds",
  maxAttempts: 3,
  initialBackoff: "0 millis",
  maxBackoff: "10 seconds",
  ...overrides,
});

const mapError = (error: unknown) =>
  new RegistryRequestFailed({
    category: "network",
    detail: "Registry request failed.",
    cause: error,
  });

const execute = <A, E>(
  effect: Effect.Effect<A, E, RegistryRequestAttempt | Scope.Scope>,
  options?: {
    readonly replaySafety?: RegistryRequestReplaySafety;
    readonly policy?: RegistryRequestPolicy;
  },
) =>
  executeRegistryRequest(effect, {
    operation: "test",
    purpose: "listing",
    request: requestMetadata,
    replaySafety: options?.replaySafety ?? { kind: "safe" },
    mapError,
    policy: options?.policy ?? policy(),
  });

const transportError = () =>
  new HttpClientError.HttpClientError({
    reason: new HttpClientError.TransportError({
      request,
      cause: new Error("ECONNRESET"),
      description: "Connection reset",
    }),
  });

const rateLimited = (retryAfterSeconds: number) => {
  const response = HttpClientResponse.fromWeb(request, new Response(undefined, { status: 429 }));
  const cause = {
    type: "about:blank",
    title: "Retry later",
    status: 429,
    detail: "The Registry is temporarily unavailable.",
    code: "service_unavailable",
    details: { retryable: true, retryAfterSeconds },
  };
  return RegistryClientError("Test429", cause, response);
};

describe("executeRegistryRequest", () => {
  it.effect("holds a shared request permit until the response body completes", () =>
    Effect.gen(function* () {
      const budget = yield* makeOperationRequestBudget({ invocation: 1, origin: 1 });
      const bodyStarted = yield* Deferred.make<void>();
      const releaseBody = yield* Deferred.make<void>();
      const secondStarted = yield* Ref.make(false);

      const first = yield* execute(
        Deferred.succeed(bodyStarted, undefined).pipe(
          Effect.andThen(Deferred.await(releaseBody)),
          Effect.as("first"),
        ),
      ).pipe(Effect.provideService(OperationRequestBudget, budget), Effect.forkChild);
      yield* Deferred.await(bodyStarted);

      const second = yield* execute(Ref.set(secondStarted, true).pipe(Effect.as("second"))).pipe(
        Effect.provideService(OperationRequestBudget, budget),
        Effect.forkChild({ startImmediately: true }),
      );
      expect(yield* Ref.get(secondStarted)).toBe(false);

      yield* Deferred.succeed(releaseBody, undefined);
      expect(yield* Fiber.join(first)).toBe("first");
      expect(yield* Fiber.join(second)).toBe("second");
      expect(yield* Ref.get(secondStarted)).toBe(true);
    }),
  );

  it.effect("returns the transport result of a successful single-attempt mutation", () =>
    Effect.gen(function* () {
      const result = yield* execute(RegistryRequestAttempt, {
        replaySafety: { kind: "mutation" },
      });
      expect(result).toMatchObject({ n: 1, of: 1, replaySafe: false });
    }),
  );

  it.effect.each([
    { label: "a safe read", replaySafety: { kind: "safe" }, replaySafe: true },
    { label: "a mutation", replaySafety: { kind: "mutation" }, replaySafe: false },
    {
      label: "a write with an empty idempotency key",
      replaySafety: { kind: "idempotency-keyed", idempotencyKey: "" },
      replaySafe: false,
    },
    {
      label: "a write with an idempotency key",
      replaySafety: { kind: "idempotency-keyed", idempotencyKey: "operation-1" },
      replaySafe: true,
    },
  ] as const)("limits replay of $label after a connection reset", ({ replaySafety, replaySafe }) =>
    Effect.gen(function* () {
      const attempts: Array<{ n: number; of: number; replaySafe: boolean }> = [];
      const error = yield* execute(
        Effect.gen(function* () {
          const attempt = yield* RegistryRequestAttempt;
          attempts.push({ n: attempt.n, of: attempt.of, replaySafe: attempt.replaySafe });
          return yield* transportError();
        }),
        { replaySafety },
      ).pipe(Effect.flip);

      const numbers = replaySafe ? [1, 2, 3] : [1];
      expect(attempts).toEqual(numbers.map((n) => ({ n, of: numbers.length, replaySafe })));
      expect(error.category).toBe("network");
      expect(error.metadata?.requestPolicy).toMatchObject({
        replaySafety: replaySafety.kind,
        retryable: true,
        attemptCount: numbers.length,
        maxAttempts: numbers.length,
        stoppedBy: replaySafe ? "attempt-limit" : "replay-unsafe",
      });
    }),
  );

  it.effect("releases each attempt before honoring the typed 429 retry delay", () =>
    Effect.gen(function* () {
      const attempts = yield* Ref.make(0);
      const released = yield* Ref.make(0);
      const waiting = yield* Deferred.make<RegistryRetryWait>();
      const requests = yield* Ref.make<ReadonlyArray<string>>([]);
      const ended = yield* Ref.make<ReadonlyArray<string>>([]);
      const fiber = yield* execute(
        Effect.gen(function* () {
          yield* Effect.addFinalizer(() => Ref.update(released, (n) => n + 1));
          const attempt = yield* Ref.updateAndGet(attempts, (count) => count + 1);
          if (attempt === 1) return yield* Effect.fail(rateLimited(2));
          return "ok";
        }),
      ).pipe(
        Effect.provideService(RegistryRequestObservation, {
          observe: (purpose, work) =>
            Ref.update(requests, (seen) => [...seen, purpose]).pipe(Effect.andThen(work)),
          waiting: (retry) => Deferred.succeed(waiting, retry).pipe(Effect.asVoid),
          ended: (requestId) => Ref.update(ended, (ids) => [...ids, requestId]),
        }),
        Effect.forkChild,
      );

      const retry = yield* Deferred.await(waiting);
      expect(retry).toMatchObject({
        purpose: "listing",
        nextAttempt: 2,
        maxAttempts: 3,
        delayMillis: 2_000,
      });
      expect(yield* Ref.get(released)).toBe(1);
      yield* TestClock.adjust("1999 millis");
      expect(yield* Ref.get(attempts)).toBe(1);
      expect(yield* Ref.get(ended)).toEqual([]);
      yield* TestClock.adjust("1 millis");

      expect(yield* Fiber.join(fiber)).toBe("ok");
      expect(yield* Ref.get(attempts)).toBe(2);
      expect(yield* Ref.get(released)).toBe(2);
      expect(yield* Ref.get(ended)).toEqual([retry.requestId]);
      expect(yield* Ref.get(requests)).toEqual(["listing"]);
    }),
  );

  it.effect("fails a hung attempt at the per-request timeout", () =>
    Effect.gen(function* () {
      const fiber = yield* execute(Effect.never, {
        replaySafety: { kind: "mutation" },
        policy: policy({ requestTimeout: "1 second", totalDeadline: "5 seconds" }),
      }).pipe(Effect.flip, Effect.forkChild);

      yield* TestClock.adjust("1 second");
      const error = yield* Fiber.join(fiber);

      expect(error.category).toBe("timeout");
    }),
  );

  it.effect("preserves cancellation during an in-flight request", () =>
    Effect.gen(function* () {
      const started = yield* Deferred.make<void>();
      const interruptions = yield* Ref.make(0);
      const fiber = yield* execute(
        Deferred.succeed(started, undefined).pipe(
          Effect.andThen(Effect.never),
          Effect.onInterrupt(() => Ref.update(interruptions, (count) => count + 1)),
        ),
      ).pipe(Effect.forkChild);

      yield* Deferred.await(started);
      yield* Fiber.interrupt(fiber);

      expect(yield* Ref.get(interruptions)).toBe(1);
    }),
  );
});
