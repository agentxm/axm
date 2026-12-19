import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as TestClock from "effect/testing/TestClock";
import { describe, expect, it } from "@effect/vitest";
import { makeOperationRequestBudget, OperationRequestBudget } from "@agentxm/host-primitives";
import { defineSpecification } from "@agentxm/specification-metadata";
import { ArtifactHttpClient, downloadHttpArtifact, httpArtifactDigest } from "./index.js";

export const specification = defineSpecification({
  requirement: "extensions/acquisition/http-artifacts-verify-content",
  title: "HTTP artifacts are bounded and verified against accepted bytes",
  statement:
    "AXM shall download public artifacts over credential-free HTTPS with bounded, validated redirects, hold shared invocation and origin permits through each response disposal, validate all inventory paths before concurrent checks and replay, enforce finite body and aggregate limits while streaming, retain publisher order, and cancel outstanding transfers and discard incomplete content on failure, interruption or digest mismatch.",
  class: "functional",
  role: "supporting",
  goals: ["trustworthy-distribution", "safe-repetition"],
  methods: ["example", "boundary-value"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const original = new TextEncoder().encode("# Original bytes\r\n");

describe("HTTP artifact download", () => {
  it.effect("holds each permit through body disposal and changes origin on redirect", () =>
    Effect.gen(function* () {
      const budget = yield* makeOperationRequestBudget({ invocation: 2, origin: 1 });
      const blocked = yield* Deferred.make<void>();
      const redirected = yield* Deferred.make<void>();
      const events: string[] = [];
      const client = HttpClient.make((request, url, signal) =>
        Effect.gen(function* () {
          events.push(url.pathname);
          signal.addEventListener("abort", () => events.push(`closed ${url.pathname}`), {
            once: true,
          });
          if (url.pathname === "/slow") {
            yield* Deferred.succeed(blocked, undefined);
            return HttpClientResponse.fromWeb(request, new Response(new ReadableStream()));
          }
          if (url.pathname === "/redirect") {
            yield* Deferred.succeed(redirected, undefined);
            return HttpClientResponse.fromWeb(
              request,
              new Response(null, {
                status: 302,
                headers: { location: "https://cdn.test/target" },
              }),
            );
          }
          return HttpClientResponse.fromWeb(request, new Response(original));
        }),
      );
      const read = (url: string) =>
        downloadHttpArtifact(new URL(url)).pipe(
          Effect.provideService(ArtifactHttpClient, client),
          Effect.provideService(OperationRequestBudget, budget),
        );
      const slow = yield* read("https://cdn.test/slow").pipe(Effect.forkChild);
      yield* Deferred.await(blocked);
      const follow = yield* read("https://publisher.test/redirect").pipe(Effect.forkChild);
      yield* Deferred.await(redirected);
      // The redirect must give back the publisher slot while waiting on the busy CDN.
      yield* read("https://publisher.test/other");
      const admitted = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const competitor = yield* budget
        .withAttempt(
          "https://registry.test",
          Effect.andThen(Deferred.succeed(admitted, undefined), Deferred.await(release)),
        )
        .pipe(Effect.forkChild);
      yield* Deferred.await(admitted);
      const queued = yield* read("https://another.test/queued").pipe(Effect.forkChild);
      yield* TestClock.adjust(1);
      expect(events).toEqual(["/slow", "/redirect", "closed /redirect", "/other", "closed /other"]);
      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(competitor);
      yield* Fiber.join(queued);
      yield* Fiber.interrupt(slow);
      yield* Fiber.join(follow);
      expect(events.slice(-5)).toEqual([
        "/queued",
        "closed /queued",
        "closed /slow",
        "/target",
        "closed /target",
      ]);
    }),
  );

  it.effect("preserves bytes and verifies the final response across an HTTPS redirect", () =>
    Effect.gen(function* () {
      const seen: string[] = [];
      const client = HttpClient.make((request) =>
        Effect.sync(() => {
          seen.push(request.url);
          return HttpClientResponse.fromWeb(
            request,
            seen.length === 1
              ? new Response(null, {
                  status: 302,
                  headers: { location: "https://cdn.example.com/SKILL.md" },
                })
              : new Response(original, { headers: { "content-type": "text/markdown" } }),
          );
        }),
      );
      const result = yield* downloadHttpArtifact(new URL("https://example.com/skill"), {
        digest: httpArtifactDigest(original),
      }).pipe(Effect.provideService(ArtifactHttpClient, client));
      expect(Array.from(result.bytes)).toEqual(Array.from(original));
      expect(result.url.href).toBe("https://cdn.example.com/SKILL.md");
      expect(result.digest).toBe(httpArtifactDigest(original));
      expect(seen).toEqual(["https://example.com/skill", "https://cdn.example.com/SKILL.md"]);
    }),
  );

  it.effect("refuses partial transfers even when the delivered bytes match the digest", () =>
    Effect.gen(function* () {
      for (const response of [
        new Response(original, { status: 206 }),
        new Response(original, { headers: { "content-length": String(original.length + 1) } }),
      ]) {
        const client = HttpClient.make((request) =>
          Effect.succeed(HttpClientResponse.fromWeb(request, response)),
        );
        const failure = yield* downloadHttpArtifact(new URL("https://example.com/SKILL.md"), {
          digest: httpArtifactDigest(original),
        }).pipe(Effect.provideService(ArtifactHttpClient, client), Effect.flip);
        expect(failure._tag).toBe("SourceNetworkFailure");
      }
    }),
  );

  it.effect("checks the decoded bytes of a content-encoded response", () =>
    Effect.gen(function* () {
      // Fetch reports the wire length but supplies the decoded stream to the client.
      const client = HttpClient.make((request) =>
        Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            new Response(original, {
              headers: { "content-length": "38", "content-encoding": "gzip" },
            }),
          ),
        ),
      );
      const result = yield* downloadHttpArtifact(new URL("https://example.com/SKILL.md"), {
        digest: httpArtifactDigest(original),
      }).pipe(Effect.provideService(ArtifactHttpClient, client));
      expect(result.bytes).toEqual(original);
    }),
  );

  it.effect("rejects changed bytes and oversized bodies without a declared length", () =>
    Effect.gen(function* () {
      const client = HttpClient.make((request) =>
        Effect.succeed(HttpClientResponse.fromWeb(request, new Response(original))),
      );
      const mismatch = yield* downloadHttpArtifact(new URL("https://example.com/SKILL.md"), {
        digest: httpArtifactDigest(new Uint8Array()),
      }).pipe(Effect.provideService(ArtifactHttpClient, client), Effect.flip);
      expect(mismatch).toMatchObject({ _tag: "SourceNotResolvable", category: "validation" });
      const oversized = yield* downloadHttpArtifact(new URL("https://example.com/SKILL.md"), {
        maxBytes: 2,
      }).pipe(Effect.provideService(ArtifactHttpClient, client), Effect.flip);
      expect(oversized._tag).toBe("SourceNetworkFailure");
    }),
  );

  for (const target of [
    "http://example.com/SKILL.md",
    "https://user:password@example.com/SKILL.md",
  ]) {
    it.effect(`refuses an unsafe source URL before transport: ${new URL(target).protocol}`, () =>
      Effect.gen(function* () {
        const client = HttpClient.make(() => Effect.die("Unsafe URL reached transport"));
        const failure = yield* downloadHttpArtifact(new URL(target)).pipe(
          Effect.provideService(ArtifactHttpClient, client),
          Effect.flip,
        );
        expect(failure).toMatchObject({ _tag: "SourceNotResolvable", category: "validation" });
      }),
    );
  }

  it.effect("refuses redirect downgrades and redirect loops", () =>
    Effect.gen(function* () {
      for (const location of ["http://example.com/unsafe", "https://example.com/loop"]) {
        let calls = 0;
        const client = HttpClient.make((request) =>
          Effect.sync(() => {
            calls++;
            return HttpClientResponse.fromWeb(
              request,
              new Response(null, { status: 302, headers: { location } }),
            );
          }),
        );
        const failure = yield* downloadHttpArtifact(new URL("https://example.com/start")).pipe(
          Effect.provideService(ArtifactHttpClient, client),
          Effect.flip,
        );
        expect(["SourceNotResolvable", "SourceNetworkFailure"]).toContain(failure._tag);
        expect(calls).toBe(location.startsWith("http:") ? 1 : 11);
      }
    }),
  );
});
