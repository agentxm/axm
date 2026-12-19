import * as HttpClientError from "effect/http/HttpClientError";
import { OperationRequestBudget } from "@agentxm/host-primitives";
import { RegistryFailureObservation } from "./failure-observation.js";
import type * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Cause from "effect/Cause";
import * as Clock from "effect/Clock";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import type * as Scope from "effect/Scope";
import * as Exit from "effect/Exit";
import type * as Tracer from "effect/Tracer";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as Schedule from "effect/Schedule";
import * as Context from "effect/Context";

import { isAnyRegistryClientError, isTransientTransportError } from "./error-mapping.js";
import {
  RegistryOperationFailed,
  RegistryProblem,
  RegistryRequestFailed,
  type RegistryClientFailure,
  type RegistryErrorMetadata,
  type RegistryRequestMetadata,
} from "./errors.js";
import { registryRetryAfterSeconds } from "./retry-after.js";
import { RegistryRequestAttempt } from "./request-attempt.js";

/** Stable operation categories; never derived from request URLs or user input. */
export type RegistryRequestPurpose =
  | "index"
  | "exact-version"
  | "metadata"
  | "listing"
  | "owner"
  | "eligibility"
  | "download"
  | "existence"
  | "publish"
  | "preview"
  | "visibility"
  | "discovery"
  | "other";

export interface RegistryRequestPolicy {
  readonly requestTimeout: Duration.Input;
  readonly totalDeadline: Duration.Input;
  readonly maxAttempts: number;
  readonly initialBackoff: Duration.Input;
  readonly maxBackoff: Duration.Input;
}

/** One request's scheduled retry, with a stable identity across its wait. */
export interface RegistryRetryWait {
  readonly requestId: string;
  readonly operation: string;
  readonly purpose: RegistryRequestPurpose;
  readonly nextAttempt: number;
  readonly maxAttempts: number;
  readonly delayMillis: number;
}

/** Optional operation-scoped observation for all policy-governed Registry requests. */
export class RegistryRequestObservation extends Context.Service<
  RegistryRequestObservation,
  {
    /** One request, including its attempts, response decoding and retry waits. */
    readonly observe: <A, E>(
      purpose: RegistryRequestPurpose,
      request: Effect.Effect<A, E>,
    ) => Effect.Effect<A, E>;
    readonly waiting: (retry: RegistryRetryWait) => Effect.Effect<void>;
    readonly ended: (requestId: string) => Effect.Effect<void>;
  }
>()("@agentxm/registry-client/request-policy/RegistryRequestObservation") {}

const DEFAULT_REGISTRY_REQUEST_POLICY: RegistryRequestPolicy = {
  requestTimeout: "10 seconds",
  totalDeadline: "30 seconds",
  maxAttempts: 3,
  initialBackoff: "200 millis",
  maxBackoff: "2 seconds",
};

/** A publish may legitimately spend longer validating and persisting an archive. */
export const PUBLISH_REGISTRY_REQUEST_POLICY: RegistryRequestPolicy = {
  requestTimeout: "5 minutes",
  totalDeadline: "5 minutes",
  maxAttempts: 1,
  initialBackoff: "200 millis",
  maxBackoff: "2 seconds",
};

export type RegistryRequestReplaySafety =
  | { readonly kind: "safe" }
  | { readonly kind: "mutation" }
  | { readonly kind: "idempotency-keyed"; readonly idempotencyKey: string };

interface RetryEvidence {
  readonly response: HttpClientResponse.HttpClientResponse;
  readonly body: unknown;
}

const retryEvidence = (error: unknown): RetryEvidence | undefined => {
  if (HttpClientError.isHttpClientError(error) && error.reason._tag === "StatusCodeError") {
    return { response: error.reason.response, body: undefined };
  }
  if (HttpClientError.isHttpClientError(error)) return undefined;
  if (isAnyRegistryClientError(error)) {
    return { response: error.response, body: error.cause };
  }
  return undefined;
};

const isRetryableRegistryError = (error: unknown): boolean => {
  if (Cause.isTimeoutError(error)) return true;
  if (HttpClientError.isHttpClientError(error)) {
    if (error.reason._tag === "TransportError") return isTransientTransportError(error);
    if (error.reason._tag !== "StatusCodeError") return false;
  }

  const evidence = retryEvidence(error);
  if (evidence === undefined) return false;
  return [408, 429, 500, 502, 503, 504].includes(evidence.response.status);
};

const getStringField = (value: unknown, field: string): string | undefined => {
  if (typeof value !== "object" || value === null) return undefined;
  const fieldValue: unknown = Reflect.get(value, field);
  return typeof fieldValue === "string" ? fieldValue : undefined;
};

const requestIdFromError = (error: unknown): string | undefined => {
  const body = retryEvidence(error)?.body;
  return getStringField(body, "requestId");
};

const retryAfter = Effect.fnUntraced(function* (error: unknown) {
  const evidence = retryEvidence(error);
  if (evidence === undefined) return undefined;
  const nowMillis = yield* Clock.currentTimeMillis;
  return registryRetryAfterSeconds({
    status: evidence.response.status,
    body: evidence.body,
    response: evidence.response,
    nowMillis,
  });
});

const retrySchedule = (
  policy: RegistryRequestPolicy,
  operation: string,
  onRetryWaiting?: (
    retry: Pick<RegistryRetryWait, "nextAttempt" | "maxAttempts" | "delayMillis">,
  ) => Effect.Effect<void>,
) => {
  const totalDeadlineMillis = Duration.toMillis(Duration.fromInputUnsafe(policy.totalDeadline));
  const maxBackoffMillis = Duration.toMillis(Duration.fromInputUnsafe(policy.maxBackoff));

  return Schedule.exponential(policy.initialBackoff).pipe(
    Schedule.setInputType<unknown>(),
    Schedule.jittered,
    Schedule.modifyDelay(({ duration, input }) =>
      Effect.map(retryAfter(input), (serverSeconds) => {
        const cappedBackoff = Math.min(Duration.toMillis(duration), maxBackoffMillis);
        return Duration.millis(
          serverSeconds === undefined
            ? cappedBackoff
            : Math.max(cappedBackoff, serverSeconds * 1_000),
        );
      }),
    ),
    Schedule.while(
      ({ input, elapsed, duration }) =>
        isRetryableRegistryError(input) &&
        elapsed + Duration.toMillis(duration) <= totalDeadlineMillis,
    ),
    Schedule.upTo({ times: Math.max(0, policy.maxAttempts - 1) }),
    Schedule.tap(({ attempt, duration, input }) =>
      Effect.logDebug("Retrying Registry request", {
        service: "registry",
        operation,
        nextAttempt: attempt + 1,
        delayMillis: Duration.toMillis(duration),
        ...(requestIdFromError(input) === undefined
          ? {}
          : { requestId: requestIdFromError(input) }),
      }).pipe(
        Effect.andThen(
          onRetryWaiting === undefined
            ? Effect.void
            : onRetryWaiting({
                nextAttempt: attempt + 1,
                maxAttempts: policy.maxAttempts,
                delayMillis: Duration.toMillis(duration),
              }),
        ),
      ),
    ),
  );
};

const isReplaySafe = (safety: RegistryRequestReplaySafety): boolean =>
  safety.kind === "safe" ||
  (safety.kind === "idempotency-keyed" && safety.idempotencyKey.length > 0);

const retryStopReason = (args: {
  readonly retryable: boolean;
  readonly replaySafe: boolean;
  readonly attemptCount: number;
  readonly maxAttempts: number;
  readonly deadlineExpired: boolean;
}): "attempt-limit" | "deadline" | "replay-unsafe" | undefined => {
  if (!args.retryable) return undefined;
  if (!args.replaySafe) return "replay-unsafe";
  if (args.deadlineExpired || args.attemptCount < args.maxAttempts) return "deadline";
  return "attempt-limit";
};

const withRequestPolicyMetadata = (
  error: RegistryClientFailure,
  args: {
    readonly request: RegistryRequestMetadata;
    readonly replaySafety: RegistryRequestReplaySafety;
    readonly attemptCount: number;
    readonly maxAttempts: number;
    readonly retryable: boolean;
    readonly deadlineExpired: boolean;
    readonly response?: { readonly status: number; readonly requestId?: string };
  },
): RegistryClientFailure => {
  const replaySafe = isReplaySafe(args.replaySafety);
  const stoppedBy = retryStopReason({
    retryable: args.retryable,
    replaySafe,
    attemptCount: args.attemptCount,
    maxAttempts: args.maxAttempts,
    deadlineExpired: args.deadlineExpired,
  });
  const metadata: RegistryErrorMetadata = {
    ...error.metadata,
    request: { ...args.request, ...error.metadata?.request },
    ...((error.metadata?.response ?? args.response) === undefined
      ? {}
      : { response: error.metadata?.response ?? args.response }),
    requestPolicy: {
      retryable: args.retryable,
      attemptCount: args.attemptCount,
      maxAttempts: replaySafe ? args.maxAttempts : 1,
      exhausted: args.retryable,
      ...(stoppedBy === undefined ? {} : { stoppedBy }),
      replaySafety: args.replaySafety.kind,
    },
  };
  switch (error._tag) {
    case "RegistryProblem":
      return new RegistryProblem({
        category: error.category,
        ...(error.title === undefined ? {} : { title: error.title }),
        ...(error.detail === undefined ? {} : { detail: error.detail }),
        metadata,
        ...(error.suggestions === undefined ? {} : { suggestions: error.suggestions }),
        cause: error.cause,
      });
    case "RegistryRequestFailed":
      return new RegistryRequestFailed({
        ...(error.reason === undefined ? {} : { reason: error.reason }),
        category: error.category,
        detail: error.detail,
        metadata,
        ...(error.suggestions === undefined ? {} : { suggestions: error.suggestions }),
        ...(error.cause === undefined ? {} : { cause: error.cause }),
      });
    case "RegistryOperationFailed":
      return new RegistryOperationFailed({
        category: error.category,
        detail: error.detail,
        metadata,
        ...(error.suggestions === undefined ? {} : { suggestions: error.suggestions }),
        ...(error.cause === undefined ? {} : { cause: error.cause }),
      });
    case "RegistryOperationUnsupported":
      return error;
  }
};

export const executeRegistryRequest = Effect.fnUntraced(function* <A, E>(
  effect: Effect.Effect<A, E, RegistryRequestAttempt | Scope.Scope>,
  args: {
    readonly operation: string;
    readonly purpose?: RegistryRequestPurpose;
    readonly batchSize?: number;
    readonly request: RegistryRequestMetadata;
    readonly replaySafety: RegistryRequestReplaySafety;
    readonly mapError: (error: E, nowMillis: number) => RegistryClientFailure;
    readonly policy?: RegistryRequestPolicy;
  },
  // The policy owns attempt evidence and releases response bodies before each retry.
): Effect.fn.Return<A, RegistryClientFailure> {
  const policy = args.policy ?? DEFAULT_REGISTRY_REQUEST_POLICY;
  const maxAttempts = Math.max(1, policy.maxAttempts);
  const replaySafe = isReplaySafe(args.replaySafety);
  // A request the policy will not replay gets exactly one attempt, whatever
  // the policy allows, and says so to the work it governs.
  const attemptLimit = replaySafe ? maxAttempts : 1;
  const attempts = yield* Ref.make(0);
  const lastRequestId = yield* Ref.make(Option.none<string>());
  const lastResponse = yield* Ref.make(
    Option.none<{ readonly status: number; readonly requestId?: string }>(),
  );
  const waiting = yield* Ref.make(false);
  const retrySpan = yield* Ref.make(Option.none<Tracer.Span>());
  const budget = yield* Effect.serviceOption(OperationRequestBudget);
  // The governed effect includes response decoding/body consumption. HTTP transport
  // spans alone end when headers arrive. Keep the permit through the full attempt.
  const completeAttempt = Effect.gen(function* () {
    const active = yield* RegistryRequestAttempt;
    yield* Effect.annotateCurrentSpan({
      "axm.registry.attempt": active.n,
      "axm.registry.max-attempts": active.of,
      "axm.registry.purpose": args.purpose ?? "other",
      "axm.work.executed": 1,
    });
    return yield* effect;
  }).pipe(
    Effect.scoped,
    Effect.timeout(policy.requestTimeout),
    Effect.withSpan("axm.registry.attempt"),
  );
  const attempt = Option.match(budget, {
    onNone: () => completeAttempt,
    onSome: (service) => service.withAttempt(new URL(args.request.url).origin, completeAttempt),
  });
  const retrySession = Option.match(yield* Effect.serviceOption(RegistryRequestObservation), {
    onNone: () => undefined,
    onSome: (observer) => ({ observer, requestId: globalThis.crypto.randomUUID() }),
  });
  const endRetryWait = (exit: Exit.Exit<unknown, unknown> = Exit.void) =>
    Effect.uninterruptible(
      Effect.gen(function* () {
        const span = yield* Ref.getAndSet(retrySpan, Option.none());
        if (Option.isSome(span)) {
          const now = yield* Clock.currentTimeNanos;
          span.value.end(now, exit);
        }
        const wasWaiting = yield* Ref.getAndSet(waiting, false);
        if (wasWaiting && retrySession !== undefined)
          yield* retrySession.observer.ended(retrySession.requestId);
      }),
    );
  const countedAttempt = Ref.updateAndGet(attempts, (count) => count + 1).pipe(
    Effect.flatMap((n) =>
      Effect.gen(function* () {
        const requestId = globalThis.crypto.randomUUID();
        yield* Ref.set(lastRequestId, Option.some(requestId));
        yield* Ref.set(lastResponse, Option.none());
        yield* endRetryWait();
        return yield* Effect.provideService(attempt, RegistryRequestAttempt, {
          n,
          replaySafe,
          of: attemptLimit,
          requestId,
          observeResponse: (response) => Ref.set(lastResponse, Option.some(response)),
        });
      }),
    ),
  );
  const onRetryWaiting = (
    retry: Pick<RegistryRetryWait, "nextAttempt" | "maxAttempts" | "delayMillis">,
  ) =>
    Effect.uninterruptible(
      Effect.gen(function* () {
        const span = yield* Effect.makeSpan("axm.registry.retry-wait", {
          attributes: {
            "axm.registry.attempt": retry.nextAttempt,
            "axm.registry.max-attempts": retry.maxAttempts,
            "axm.registry.purpose": args.purpose ?? "other",
            "axm.wait.milliseconds": retry.delayMillis,
          },
        });
        yield* Ref.set(retrySpan, Option.some(span));
        if (retrySession !== undefined) {
          yield* retrySession.observer.waiting({
            ...retry,
            requestId: retrySession.requestId,
            operation: args.operation,
            purpose: args.purpose ?? "other",
          });
          yield* Ref.set(waiting, true);
        }
      }),
    );
  const executed = replaySafe
    ? countedAttempt.pipe(Effect.retry(retrySchedule(policy, args.operation, onRetryWaiting)))
    : countedAttempt;

  const request = executed.pipe(
    Effect.onExit((exit) => endRetryWait(exit)),
    Effect.timeout(policy.totalDeadline),
    Effect.catch((error) =>
      Ref.get(attempts).pipe(
        Effect.tap((attemptCount) =>
          Effect.logDebug("Registry request finished with an error", {
            service: "registry",
            operation: args.operation,
            attemptCount,
            replaySafety: args.replaySafety.kind,
            ...(requestIdFromError(error) === undefined
              ? {}
              : { requestId: requestIdFromError(error) }),
          }),
        ),
        Effect.flatMap((attemptCount) =>
          Clock.currentTimeMillis.pipe(
            Effect.flatMap((nowMillis) =>
              Effect.gen(function* () {
                const requestId = Option.getOrUndefined(yield* Ref.get(lastRequestId));
                const response = Option.getOrUndefined(yield* Ref.get(lastResponse));
                const request = {
                  ...args.request,
                  ...(requestId === undefined ? {} : { requestId }),
                };
                const deadlineExpired = Cause.isTimeoutError(error);
                const mapped = deadlineExpired
                  ? new RegistryRequestFailed({
                      reason: "deadline",
                      category: "timeout",
                      detail: "Registry request did not complete within the configured deadline.",
                      metadata: { request },
                      cause: error,
                    })
                  : args.mapError(error, nowMillis);
                const finalFailure = withRequestPolicyMetadata(mapped, {
                  request,
                  replaySafety: args.replaySafety,
                  attemptCount,
                  maxAttempts,
                  retryable: deadlineExpired || isRetryableRegistryError(error),
                  deadlineExpired,
                  ...(response === undefined ? {} : { response }),
                });
                yield* Effect.annotateCurrentSpan("axm.failure.category", finalFailure.category);
                const observer = yield* Effect.serviceOption(RegistryFailureObservation);
                if (Option.isSome(observer))
                  yield* observer.value
                    .failed(finalFailure)
                    .pipe(Effect.catchCause(() => Effect.void));
                return yield* finalFailure;
              }),
            ),
          ),
        ),
      ),
    ),
    Effect.withSpan("axm.registry.request", {
      attributes: {
        "axm.registry.purpose": args.purpose ?? "other",
        "axm.registry.batch-size": args.batchSize ?? 1,
        "axm.work.requested": 1,
      },
    }),
  );
  return yield* retrySession === undefined
    ? request
    : retrySession.observer.observe(args.purpose ?? "other", request);
});
