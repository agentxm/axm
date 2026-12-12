import { describe, expect, it, vi } from "@effect/vitest";
import { releaseHttpLayer } from "./release-http.js";
import * as Random from "effect/Random";
import * as TestClock from "effect/testing/TestClock";
import * as HttpClient from "effect/http/HttpClient";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import {
  contentIntegrity,
  PublicationReadbackTimeout,
  ReleaseBoundaryFailed,
  SupersededRelease,
} from "./release-publication.js";
import {
  readNpmPublication,
  verifyNpmDownload,
  requireInitializedNpmPackages,
  reconcileNpmStableTag,
} from "./release-npm-publication.js";

const bytes = new TextEncoder().encode("candidate");
const integrity = contentIntegrity(bytes);

const boundedObservation = (timeoutMs = 10) => ({
  timeoutMs,
  initialDelayMs: 1,
  maxDelayMs: 1,
});

/** Exercise real Effect schedules and deadlines with the test clock. */
const advance = <A, E, R>(program: Effect.Effect<A, E, R>, milliseconds = 100) =>
  Effect.gen(function* () {
    const fiber = yield* program.pipe(
      Effect.provideService(Random.Random, { nextIntUnsafe: () => 0, nextDoubleUnsafe: () => 0.5 }),
      Effect.forkChild,
    );
    yield* TestClock.adjust(milliseconds);
    return yield* Fiber.join(fiber);
  });

type Fetcher = (...args: Parameters<typeof fetch>) => ReturnType<typeof fetch>;

const withFetch = <A, E, R>(
  program: Effect.Effect<A, E, R | HttpClient.HttpClient>,
  fetcher: Fetcher,
) =>
  program.pipe(
    Effect.provide(releaseHttpLayer),
    Effect.provideService(
      FetchHttpClient.Fetch,
      Object.assign(fetcher, { preconnect: () => undefined }),
    ),
  );

describe("npm download readiness", () => {
  const input = { name: "axm.sh", version: "1.2.3", integrity };
  const tarball = "https://registry.npmjs.org/axm.sh/-/axm.sh-1.2.3.tgz";
  const metadata = (digest = integrity, url = tarball) =>
    Response.json({
      "dist-tags": { latest: "1.2.3" },
      versions: { "1.2.3": { dist: { integrity: digest, tarball: url } } },
    });

  it.effect("waits beyond visible metadata until the exact tarball can be downloaded", () =>
    Effect.gen(function* () {
      let downloads = 0;
      const fetcher: Fetcher = async (url) => {
        if (String(url) !== tarball) return metadata();
        downloads += 1;
        return downloads < 3 ? new Response(null, { status: 404 }) : new Response(bytes);
      };
      yield* advance(withFetch(verifyNpmDownload(input, boundedObservation()), fetcher));
      expect(downloads).toBe(3);
    }),
  );

  it.effect(
    "fails at its deadline when metadata exists but tarball bytes never become visible",
    () =>
      Effect.gen(function* () {
        const failure = yield* advance(
          Effect.flip(
            withFetch(verifyNpmDownload(input, boundedObservation()), async (url) =>
              String(url) === tarball ? new Response(null, { status: 404 }) : metadata(),
            ),
          ),
        );
        expect(failure).toBeInstanceOf(PublicationReadbackTimeout);
      }),
  );

  it.effect.each(["metadata", "bytes"])("rejects conflicting %s without retrying", (conflict) =>
    Effect.gen(function* () {
      const fetcher = vi.fn<Fetcher>(async (url) =>
        String(url) === tarball
          ? new Response("different bytes")
          : metadata(conflict === "metadata" ? "different" : integrity),
      );
      const failure = yield* Effect.flip(
        withFetch(verifyNpmDownload(input, boundedObservation()), fetcher),
      );
      expect(failure.message).toContain("integrity conflict");
      expect(fetcher).toHaveBeenCalledTimes(conflict === "metadata" ? 1 : 2);
    }),
  );

  it.effect("rejects an unexpected tarball origin before making that request", () =>
    Effect.gen(function* () {
      const fetcher = vi.fn<Fetcher>(async () =>
        metadata(integrity, "https://example.com/archive.tgz"),
      );
      const failure = yield* Effect.flip(
        withFetch(verifyNpmDownload(input, boundedObservation()), fetcher),
      );
      expect(failure.message).toContain("Unexpected npm tarball host");
      expect(fetcher).toHaveBeenCalledOnce();
    }),
  );
});

describe("npm publication observations", () => {
  it.effect("requests revalidation of cached metadata before accepting publication facts", () =>
    Effect.gen(function* () {
      const result = yield* withFetch(
        readNpmPublication("@agentxm/new-capability", "1.2.3"),
        async (url, init) => {
          expect(init).toMatchObject({ redirect: "error", cache: "no-store" });
          expect(new URL(String(url)).searchParams.get("write")).toBe("true");
          expect(new Headers(init?.headers).get("cache-control")).toBe("no-cache");
          return Response.json({
            "dist-tags": { latest: "1.2.3" },
            versions: { "1.2.3": { dist: { integrity } } },
          });
        },
      );
      expect(result).toEqual({ packageExists: true, latest: "1.2.3", integrity });
    }),
  );

  it.effect("distinguishes a new package from a new version of an initialized package", () =>
    Effect.gen(function* () {
      expect(
        yield* withFetch(
          readNpmPublication("@agentxm/new-capability", "1.2.3"),
          async () => new Response(null, { status: 404 }),
        ),
      ).toEqual({ packageExists: false, latest: null, integrity: null });
      expect(
        yield* withFetch(readNpmPublication("axm.sh", "1.2.3"), async () =>
          Response.json({ "dist-tags": { latest: "1.2.4" }, versions: {} }),
        ),
      ).toEqual({ packageExists: true, latest: "1.2.4", integrity: null });
    }),
  );

  it.effect("closes an unread response when the status establishes absence", () =>
    Effect.gen(function* () {
      const aborted = vi.fn();
      const missing = yield* withFetch(readNpmPublication("axm.sh", "1.2.3"), async (_, init) => {
        init?.signal?.addEventListener("abort", aborted, { once: true });
        return new Response("unread", { status: 404 });
      });
      expect(missing.packageExists).toBe(false);
      expect(aborted).toHaveBeenCalledOnce();
    }),
  );

  it.effect.each([403, 503])("does not interpret HTTP %i as absence", (status) =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(
        withFetch(
          readNpmPublication("axm.sh", "1.2.3"),
          async () => new Response(null, { status }),
        ),
      );
      expect(failure).toMatchObject({ _tag: "PublicationHttpError", status });
    }),
  );
});

describe("npm cohort initialization", () => {
  it.effect(
    "reports every missing package while accepting an initialized package without latest",
    () =>
      Effect.gen(function* () {
        const failure = yield* Effect.flip(
          withFetch(
            requireInitializedNpmPackages(["@agentxm/first", "@agentxm/ready", "@agentxm/second"]),
            async (url) =>
              new URL(String(url)).pathname.endsWith("%2Fready")
                ? Response.json({ "dist-tags": {}, versions: { "0.1.0": {} } })
                : new Response(null, { status: 404 }),
          ),
        );
        expect(failure).toMatchObject({
          _tag: "NpmPackagesUninitialized",
          packages: ["@agentxm/first", "@agentxm/second"],
        });
      }),
  );
});

describe("npm stable tag reconciliation", () => {
  it.effect("repairs an older latest tag and confirms exact bounded readback", () =>
    Effect.gen(function* () {
      const observations = ["1.2.2", "1.2.2", "1.2.3"];
      const promote = vi.fn();
      expect(
        yield* advance(
          reconcileNpmStableTag({
            name: "axm.sh",
            version: "1.2.3",
            read: Effect.sync(() => observations.shift() ?? "1.2.3"),
            promote: Effect.sync(promote),
            observation: boundedObservation(),
          }),
        ),
      ).toBe("promoted");
      expect(promote).toHaveBeenCalledOnce();
    }),
  );

  it.effect("refuses to move latest backward when a newer release is visible", () =>
    Effect.gen(function* () {
      const promote = vi.fn();
      expect(
        yield* Effect.flip(
          reconcileNpmStableTag({
            name: "axm.sh",
            version: "1.2.3",
            read: Effect.succeed("1.2.4"),
            promote: Effect.sync(promote),
          }),
        ),
      ).toBeInstanceOf(SupersededRelease);
      expect(promote).not.toHaveBeenCalled();
    }),
  );

  it.effect("accepts a failed submission when readback proves the tag moved", () =>
    Effect.gen(function* () {
      const observations = ["1.2.2", "1.2.3"];
      expect(
        yield* reconcileNpmStableTag({
          name: "axm.sh",
          version: "1.2.3",
          read: Effect.sync(() => observations.shift() ?? "1.2.3"),
          promote: Effect.fail(new ReleaseBoundaryFailed({ cause: new Error("connection reset") })),
        }),
      ).toBe("promoted");
    }),
  );
});
