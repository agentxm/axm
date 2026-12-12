import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import type * as HttpClientRequest from "effect/http/HttpClientRequest";
import type * as HttpClientResponse from "effect/http/HttpClientResponse";

export const releaseHttpLayer = Layer.merge(
  FetchHttpClient.layer,
  Layer.succeed(FetchHttpClient.RequestInit, { redirect: "error", cache: "no-store" }),
);

export class PublicationHttpError extends Error {
  readonly _tag = "PublicationHttpError";
  readonly retryable: boolean;

  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.retryable = status === 429 || status >= 500;
  }
}

const retryAfterMilliseconds = (value: string | null, now: number): number | undefined => {
  if (value === null) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - now) : undefined;
};

export const isMissingPublication = (error: unknown) =>
  error instanceof PublicationHttpError && error.status === 404;

/** One attempt owns the entire exchange, including unread status bodies. */
export const readReleaseResponse = <A, E, R>(
  owner: string,
  request: HttpClientRequest.HttpClientRequest,
  read: (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<A, E, R>,
) =>
  Effect.gen(function* () {
    const client = HttpClient.withScope(yield* HttpClient.HttpClient);
    const response = yield* client.execute(request);
    if (response.status !== 200)
      return yield* Effect.fail(
        new PublicationHttpError(
          `${owner}: HTTP ${response.status}.`,
          response.status,
          retryAfterMilliseconds(
            response.headers["retry-after"] ?? null,
            yield* Clock.currentTimeMillis,
          ),
        ),
      );
    return yield* read(response);
  }).pipe(Effect.scoped, Effect.timeout("30 seconds"));
