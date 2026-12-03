import { RegistryRequestAttempt } from "./request-attempt.js";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Ref from "effect/Ref";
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

const execute = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  options?: {
    readonly replaySafety?: RegistryRequestReplaySafety;
    readonly policy?: RegistryRequestPolicy;
  },
) =>
  executeRegistryRequest(effect, {
    operation: "test",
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
        Effect.forkChild,
      );
      yield* Effect.yieldNow;
      expect(yield* Ref.get(secondStarted)).toBe(false);

      yield* Deferred.succeed(releaseBody, undefined);
      expect(yield* Fiber.join(first)).toBe("first");
      expect(yield* Fiber.join(second)).toBe("second");
      expect(yield* Ref.get(secondStarted)).toBe(true);
    }),
  );

  it.effect("stops after the configured attempt bound", () =>
    Effect.gen(function* () {
      const attempts = yield* Ref.make(0);
      const error = yield* execute(
        Ref.update(attempts, (count) => count + 1).pipe(
          Effect.andThen(Effect.fail(transportError())),
        ),
      ).pipe(Effect.flip);

      expect(error.category).toBe("network");
      expect(yield* Ref.get(attempts)).toBe(3);
    }),
  );

  it.effect("honors typed 429 retry guidance before the next attempt", () =>
    Effect.gen(function* () {
      const attempts = yield* Ref.make(0);
      const fiber = yield* execute(
        Ref.updateAndGet(attempts, (count) => count + 1).pipe(
          Effect.flatMap((attempt) =>
            attempt === 1 ? Effect.fail(rateLimited(2)) : Effect.succeed("ok"),
          ),
        ),
      ).pipe(Effect.forkChild);

      yield* Effect.yieldNow;
      expect(yield* Ref.get(attempts)).toBe(1);
      yield* TestClock.adjust("1999 millis");
      expect(yield* Ref.get(attempts)).toBe(1);
      yield* TestClock.adjust("1 millis");

      expect(yield* Fiber.join(fiber)).toBe("ok");
      expect(yield* Ref.get(attempts)).toBe(2);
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
      const interruptions = yield* Ref.make(0);
      const fiber = yield* execute(
        Effect.never.pipe(
          Effect.onInterrupt(() => Ref.update(interruptions, (count) => count + 1)),
        ),
      ).pipe(Effect.forkChild);

      yield* Effect.yieldNow;
      yield* Fiber.interrupt(fiber);

      expect(yield* Ref.get(interruptions)).toBe(1);
    }),
  );
});

it.effect("tells the transport a mutation is not replay-safe", () =>
  Effect.gen(function* () {
    const effective = yield* execute(RegistryRequestAttempt, {
      replaySafety: { kind: "mutation" },
    });
    expect(effective.replaySafe).toBe(false);
  }),
);
