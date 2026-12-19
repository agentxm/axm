import { createHash } from "node:crypto";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";
import * as HttpClient from "effect/http/HttpClient";
import * as Context from "effect/Context";
import * as Stream from "effect/Stream";
import { OperationRequestBudget } from "@agentxm/host-primitives";
import { collectBufferedArchive } from "@agentxm/registry-client";
import {
  ArtifactDigestSchema,
  type ArtifactDigest,
} from "@agentxm/extension-model/unstable/sources/http-artifact";
import { SourceNetworkFailure, SourceNotResolvable } from "./errors.js";

/** Public artifact transport, supplied without credentials and with automatic redirects disabled. */
export class ArtifactHttpClient extends Context.Service<
  ArtifactHttpClient,
  HttpClient.HttpClient
>()("@agentxm/workspace-kernel/sources/http-download/ArtifactHttpClient") {}

const digest = Schema.decodeUnknownSync(ArtifactDigestSchema);
/** Hash the exact artifact bytes as a SHA-256 content identity. */
export const httpArtifactDigest = (bytes: Uint8Array): ArtifactDigest =>
  digest(`sha256:${createHash("sha256").update(bytes).digest("hex")}`);

/** HTTP distribution is public HTTPS content; Registry credentials never participate. */
export const validateArtifactUrl = (url: URL) =>
  url.protocol !== "https:" || url.username !== "" || url.password !== ""
    ? Effect.fail(
        new SourceNotResolvable({
          category: "validation",
          detail: "Artifact URLs must use HTTPS without embedded credentials",
        }),
      )
    : Effect.void;

interface DownloadedHttpArtifact {
  readonly url: URL;
  readonly digest: ArtifactDigest;
  readonly bytes: Uint8Array;
  readonly contentType: string | undefined;
}

// Release every response before issuing another request, including unread redirect bodies.
const readArtifactResponse = (
  client: HttpClient.HttpClient,
  url: URL,
  maxBytes?: number,
  remainingBytes?: Ref.Ref<number>,
) =>
  Effect.gen(function* () {
    const response = yield* HttpClient.withScope(client)
      .get(url)
      .pipe(
        Effect.mapError(
          (cause) =>
            new SourceNetworkFailure({ detail: "Could not download source artifact", cause }),
        ),
      );
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers["location"];
      if (location === undefined)
        return yield* new SourceNetworkFailure({
          detail: "Artifact redirect has no Location header",
        });
      const redirect = yield* Effect.try({
        try: () => new URL(location, url),
        catch: (cause) =>
          new SourceNotResolvable({
            category: "validation",
            detail: "Invalid artifact redirect URL",
            cause,
          }),
      });
      return { redirect };
    }
    if (response.status < 200 || response.status >= 300)
      return yield* new SourceNotResolvable({
        category: response.status === 404 ? "not_found" : "network",
        detail: `Artifact request returned HTTP ${response.status}`,
      });
    if (response.status === 206 || response.headers["content-range"] !== undefined)
      return yield* new SourceNetworkFailure({ detail: "Partial source artifact response" });
    // Fetch exposes the decoded body. Content-Length describes the encoded representation.
    const encoding = response.headers["content-encoding"]?.trim().toLowerCase();
    const length = Number(response.headers["content-length"]);
    const expectedBytes = Number.isSafeInteger(length) && length >= 0 ? length : undefined;
    let receivedBytes = 0;
    const bytes = yield* collectBufferedArchive(
      response.stream.pipe(
        Stream.tap((chunk) =>
          Effect.gen(function* () {
            receivedBytes += chunk.byteLength;
            // All workers debit the same allowance before the collector retains this chunk.
            if (remainingBytes !== undefined) {
              const left = yield* Ref.updateAndGet(remainingBytes, (n) => n - chunk.byteLength);
              if (left < 0)
                return yield* new SourceNotResolvable({
                  category: "validation",
                  detail: "HTTP file inventory exceeds the download byte limit",
                });
            }
          }),
        ),
      ),
      maxBytes,
      expectedBytes,
    ).pipe(
      Effect.mapError((cause) =>
        cause instanceof SourceNotResolvable
          ? cause
          : new SourceNetworkFailure({ detail: "Could not read bounded source artifact", cause }),
      ),
      Effect.ensuring(
        Effect.suspend(() => Effect.annotateCurrentSpan("axm.work.bytes", receivedBytes)),
      ),
      Effect.withSpan("axm.artifact.body", { attributes: { "axm.work.executed": 1 } }),
    );
    if (
      (encoding === undefined || encoding === "identity") &&
      expectedBytes !== undefined &&
      bytes.byteLength !== expectedBytes
    )
      return yield* new SourceNetworkFailure({
        detail: "Source artifact length differs from Content-Length",
      });
    return { bytes, contentType: response.headers["content-type"] };
  }).pipe(Effect.scoped);

/** Follow bounded redirects without allowing a protocol downgrade; verify before consumption. */
export const downloadHttpArtifact = (
  initial: URL,
  options: {
    readonly digest?: ArtifactDigest;
    readonly maxBytes?: number;
    readonly remainingBytes?: Ref.Ref<number>;
  } = {},
) =>
  Effect.gen(function* () {
    const client = yield* ArtifactHttpClient;
    const budget = yield* Effect.serviceOption(OperationRequestBudget);
    let url = initial;
    for (let redirects = 0; redirects <= 10; redirects++) {
      yield* validateArtifactUrl(url);
      // The scope closes the body inside each permit, even for a redirect to another origin.
      const attempt = readArtifactResponse(client, url, options.maxBytes, options.remainingBytes);
      const result = yield* Option.isSome(budget)
        ? budget.value.withAttempt(url.origin, attempt)
        : attempt;
      if ("redirect" in result) {
        url = result.redirect;
        continue;
      }
      const { bytes, contentType } = result;
      const actualDigest = yield* Effect.gen(function* () {
        const actual = httpArtifactDigest(bytes);
        if (options.digest !== undefined && actual !== options.digest)
          return yield* new SourceNotResolvable({
            category: "validation",
            detail: "Downloaded artifact does not match its accepted SHA-256 digest",
          });
        return actual;
      }).pipe(
        Effect.withSpan("axm.artifact.integrity", {
          attributes: { "axm.work.executed": 1, "axm.work.bytes": bytes.byteLength },
        }),
      );
      return {
        url,
        bytes,
        digest: actualDigest,
        contentType,
      } satisfies DownloadedHttpArtifact;
    }
    return yield* new SourceNetworkFailure({
      detail: "Source artifact exceeded the redirect limit",
    });
  }).pipe(
    Effect.timeout("60 seconds"),
    Effect.catchTag("TimeoutError", (cause) =>
      Effect.fail(
        new SourceNetworkFailure({ detail: "Source artifact download timed out", cause }),
      ),
    ),
  );
