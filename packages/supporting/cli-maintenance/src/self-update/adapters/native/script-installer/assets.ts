import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import * as HttpClient from "effect/http/HttpClient";
import { UpgradeFailed, type ScriptReleaseAssets } from "../../../application/index.js";

const declaredContentLength = (headers: Readonly<Record<string, string>>): number | undefined => {
  const declared = Number(headers["content-length"] ?? "");
  return Number.isFinite(declared) && declared > 0 ? declared : undefined;
};

const idleTimeout = "60 seconds";
const timedOut = () =>
  new UpgradeFailed({
    category: "timeout",
    detail: "Release asset download timed out",
  });

// The consumer owns the exchange from dispatch through the last body pull.
// Keep progressing downloads alive and bound both header and idle body waits.
const fetchAsset = (
  httpClient: HttpClient.HttpClient,
  url: string,
  purpose: "binary" | "checksums",
  report?: (received: number, total: number | undefined) => Effect.Effect<void>,
) =>
  Effect.gen(function* () {
    const response = yield* HttpClient.withScope(httpClient)
      .get(url, {
        headers: { Accept: "application/octet-stream", "User-Agent": "axm-cli" },
      })
      .pipe(
        Effect.mapError(
          (cause) =>
            new UpgradeFailed({
              category: "network",
              detail: "Release asset download did not complete",
              suggestions: [{ description: "Check the network connection and retry." }],
              cause,
            }),
        ),
        Effect.timeoutOrElse({ duration: idleTimeout, orElse: () => Effect.fail(timedOut()) }),
      );
    if (response.status !== 200) {
      return yield* new UpgradeFailed({
        category: "unavailable",
        detail: `Release asset is temporarily unavailable (status ${String(response.status)})`,
        suggestions: [{ description: "Try again after release publication completes." }],
      });
    }
    const total = declaredContentLength(response.headers);
    let received = 0;
    return response.stream.pipe(
      Stream.mapError(
        (cause) =>
          new UpgradeFailed({
            category: "network",
            detail: "Failed to read the release asset",
            cause,
          }),
      ),
      Stream.timeoutOrElse({ duration: idleTimeout, orElse: () => Stream.fail(timedOut()) }),
      Stream.tap((chunk) => {
        received += chunk.byteLength;
        return Effect.annotateCurrentSpan("axm.work.bytes", received).pipe(
          Effect.andThen(report?.(received, total) ?? Effect.void),
        );
      }),
      Stream.withSpan("axm.update.body", {
        attributes: { "axm.update.purpose": purpose, "axm.work.executed": 1 },
      }),
    );
  }).pipe(
    Stream.unwrap,
    Stream.withSpan("axm.update.request", {
      attributes: {
        "axm.update.purpose": purpose,
        "axm.work.requested": 1,
        "axm.work.executed": 1,
      },
    }),
  );

export const makeScriptReleaseAssets = (
  client: HttpClient.HttpClient,
): typeof ScriptReleaseAssets.Service => ({
  binary: (url, report) => fetchAsset(client, url, "binary", report),
  checksums: (url) =>
    fetchAsset(client, url, "checksums").pipe(Stream.decodeText(), Stream.mkString),
});
