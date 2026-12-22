/**
 * Remote registry client cases that specifications and the owning mapping
 * modules do not already decide: pagination completeness, fail-closed content
 * admission, archive integrity and bounds, and the publish request wire shape.
 */

import { createHash } from "node:crypto";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as DateTime from "effect/DateTime";
import * as Deferred from "effect/Deferred";
import * as Fiber from "effect/Fiber";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { describe, expect, it } from "@effect/vitest";

import { createRemoteRegistryClient as createRemoteRegistryClientWithPolicy } from "./remote-client.js";
import { decodeHttpRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import type { RegistryRequestPolicy } from "./request-policy.js";
import {
  PUBLICATION_SET_CONTRACT,
  archiveSha256Hex,
  publicationDescriptorDigest,
  publicationSetDigest,
} from "@agentxm/registry-protocol/unstable/registry/publication-set";
import { DiscoverPackagesRequestSchema } from "@agentxm/registry-protocol/unstable/registry/discover-schema";
import { ResolutionMetadataRequestSchema } from "@agentxm/registry-protocol/unstable/registry/resolution-metadata";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { makeArchiveCache, type ArchiveCache } from "./archive-cache.js";
import type { RegistryClientFailure } from "./errors.js";
import { MAX_BUFFERED_ARCHIVE_BYTES } from "./archive-limits.js";
import {
  testRegistryAuthority,
  admittedContentResponse,
  extensionName,
  exactVersion,
  handle,
  agentExtensionRecommendation,
  packageUrl,
} from "./test-helpers.js";

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const BASE_URL = "https://registry.agentxm.ai";
const registryOwner = handle("@acme");
const skillName = extensionName("test-skill");
const TEST_REQUEST_POLICY: RegistryRequestPolicy = {
  requestTimeout: "1 second",
  totalDeadline: "2 seconds",
  maxAttempts: 3,
  initialBackoff: "0 millis",
  maxBackoff: "0 millis",
};

const createRemoteRegistryClient = (
  baseUrl: string,
  httpClient: HttpClient.HttpClient,
  archiveCache?: ArchiveCache,
  requestPolicy: RegistryRequestPolicy = TEST_REQUEST_POLICY,
) =>
  createRemoteRegistryClientWithPolicy(
    decodeHttpRegistryEndpointSync(baseUrl),
    httpClient,
    testRegistryAuthority,
    archiveCache,
    requestPolicy,
  );

const makeIndexArgs = (name = "test-skill") => ({
  owner: registryOwner,
  type: "skill" as const,
  name: extensionName(name),
});

const makePackageArgs = (name = "test-skill", version?: string) => ({
  ...makeIndexArgs(name),
  version: version === undefined ? Option.none() : Option.some(exactVersion(version)),
});

/** Archive transport cases supply valid admission separately; callback authority has its own contract evidence. */
const makeArchiveHttpClient = (
  handler: (request: HttpClientRequest.HttpClientRequest, signal: AbortSignal) => Response,
) =>
  makeMockHttpClient((request, signal) =>
    new URL(request.url).pathname === "/v1/resolutions"
      ? admittedContentResponse(request)
      : handler(request, signal),
  );

/**
 * Create a mock HTTP client that routes to a handler based on the request.
 */
const makeMockHttpClient = (
  handler: (request: HttpClientRequest.HttpClientRequest, signal: AbortSignal) => Response,
) =>
  HttpClient.make((request, _url, signal) =>
    Effect.sync(() => HttpClientResponse.fromWeb(request, handler(request, signal))),
  );

/**
 * Create a mock HTTP client that always fails with a proper HttpClientError (transport error).
 */
const makeNetworkErrorClient = () =>
  HttpClient.make((request) =>
    Effect.fail(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.TransportError({
          request,
          cause: new Error("ECONNREFUSED"),
          description: "Connection refused",
        }),
      }),
    ),
  );

/**
 * Helper to run an effect and extract the typed registry failure.
 */
const runFailure = <A>(effect: Effect.Effect<A, RegistryClientFailure>) => Effect.flip(effect);

/**
 * Standard extension index response body.
 */
const archiveIntegrity = (bytes: Uint8Array) =>
  `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
const extensionIndexResponse = {
  name: "test-skill",
  owner: "@acme",
  type: "skill",
  publisherBindingId: "hbnd_test",
  description: "A test skill",
  repository: { url: "https://github.com/acme/test-skill" },
  license: "MIT",
  authors: [{ name: "Test Author", email: "test@acme.com" }],
  archival: null,
  deprecation: null,
  versions: [
    {
      version: "1.0.0",
      published: DateTime.makeUnsafe("2025-01-01T00:00:00Z"),
      integrity: archiveIntegrity(new Uint8Array([0x50, 0x4b, 0x03, 0x04])),
      dependencies: {},
      packages: [{ purl: "pkg:npm/react" }],
    },
    {
      version: "0.9.0",
      published: DateTime.makeUnsafe("2024-12-01T00:00:00Z"),
      integrity: "sha512-def456",
    },
  ],
};

/**
 * Standard publish success response body.
 */
const publishSuccessResponse = {
  owner: "@acme",
  type: "skill",
  name: "test-skill",
  version: "1.0.0",
  integrity: "sha512-abc123",
  sha256Hex: "abc123",
  publishedAt: "2025-01-01T00:00:00Z",
  visibility: { value: "public", disposition: "establish", source: "platform" },
  warnings: [],
  links: { html: "https://agentxm.ai/acme/skills/test-skill" },
};

/**
 * Build a typed error response matching the generated client's error schemas.
 */
const typedErrorResponse = (
  status: number,
  code: string,
  detail: string,
  extra?: Record<string, unknown>,
) =>
  new Response(
    JSON.stringify({
      type: `https://registry.agentxm.ai/v1/problems/${getProblemType(status)}`,
      status,
      detail,
      code,
      ...extra,
    }),
    {
      status,
      headers: {
        "content-type": "application/problem+json",
        "x-request-id": "fc9c43e7-e99a-46ee-a55c-c0e8ef747c62",
      },
    },
  );

/**
 * Map status codes to native problem identities in the public contract.
 */
const getProblemType = (status: number): string => {
  switch (status) {
    case 400:
      return "invalid_request";
    case 401:
      return "unauthorized";
    case 403:
      return "forbidden";
    case 404:
      return "not_found";
    case 409:
      return "conflict";
    case 413:
      return "payload_too_large";
    case 415:
      return "unsupported_media_type";
    case 422:
      return "unprocessable_entity";
    case 429:
      return "rate_limited";
    case 500:
      return "internal_error";
    case 501:
      return "not_implemented";
    case 503:
      return "service_unavailable";
    default:
      return "internal_error";
  }
};

// =============================================================================
// selectMany
// =============================================================================

it.effect("restarts a changed metadata history before returning candidates", () =>
  Effect.gen(function* () {
    const observedAt = "2026-09-22T00:00:00.000Z";
    const page = (revision: string, continuation: string | null, versions: number) => ({
      key: "0",
      outcome: "metadata",
      page: {
        publisherBindingId: "hbnd_test",
        visibility: "public",
        archival: null,
        deprecation: null,
        revision,
        observedAt,
        validUntil: "2026-09-22T00:00:30.000Z",
        versions: Array.from({ length: versions }, (_, index) => ({
          version: `1.0.${index}`,
          published: observedAt,
          integrity: `sha512-${index}`,
        })),
        continuation,
      },
    });
    const replies = [
      [page("first-revision", "next", 100)],
      [{ key: "0", outcome: "restart-required", revision: "second-revision" }],
      [page("second-revision", null, 1)],
    ];
    let calls = 0;
    const httpClient = makeMockHttpClient(() => {
      const results = replies[calls];
      calls += 1;
      if (results === undefined) throw new Error("Unexpected metadata retry");
      return new Response(
        JSON.stringify({
          schemaVersion: 2,
          purpose: "select",
          selectionPolicyVersion: "1",
          observedAt,
          results,
        }),
        { status: 200 },
      );
    });
    const client = createRemoteRegistryClient(BASE_URL, httpClient);
    const request = Schema.decodeUnknownSync(ResolutionMetadataRequestSchema)({
      schemaVersion: 2,
      purpose: "select",
      selectionPolicyVersion: "1",
      items: [
        {
          key: "0",
          identity: { owner: "@acme", type: "skill", name: "test-skill" },
        },
      ],
    });

    const results = yield* client.selectMany(request.items.map((item) => item.identity));

    expect(calls).toBe(3);
    const first = results[0];
    expect(first !== undefined && Result.isSuccess(first)).toBe(true);
    if (first !== undefined && Result.isSuccess(first)) {
      const selected = Option.getOrThrow(first.success);
      expect(selected.versions).toHaveLength(1);
      expect(selected.versions[0]?.version).toBe("1.0.0");
    }
  }),
);

// =============================================================================
// getExtensionsByScope
// =============================================================================

describe("getExtensionsByScope", () => {
  const summary = (name: string) => ({
    owner: "@acme",
    type: "skill",
    name,
    latestVersion: "1.0.0",
    deprecation: null,
    archival: null,
  });
  const listAllSkills = (client: ReturnType<typeof createRemoteRegistryClient>) =>
    client.getExtensionsByScope({
      owner: registryOwner,
      names: [],
      types: [],
      limit: Option.none(),
      offset: 0,
    });

  it.effect("follows an owner listing's cursor pages to the end", () =>
    Effect.gen(function* () {
      const listQueries: Array<Record<string, string>> = [];
      const httpClient = makeMockHttpClient((request) => {
        const url = Option.getOrThrow(HttpClientRequest.toUrl(request));
        const path = decodeURIComponent(url.pathname);
        if (path === "/v1/extensions/@acme") {
          listQueries.push(Object.fromEntries(url.searchParams));
          const page =
            url.searchParams.get("cursor") === "page-2"
              ? { extensions: [summary("second-skill")], cursor: null, hasMore: false }
              : { extensions: [summary("first-skill")], cursor: "page-2", hasMore: true };
          return new Response(JSON.stringify(page), { status: 200 });
        }
        const name = path.split("/").at(-1) ?? "";
        return new Response(JSON.stringify({ ...extensionIndexResponse, name }), { status: 200 });
      });
      const client = createRemoteRegistryClient(BASE_URL, httpClient);

      const result = yield* listAllSkills(client);

      expect(listQueries).toEqual([{ limit: "100" }, { limit: "100", cursor: "page-2" }]);
      expect(result.indexes.map((index) => index.name)).toEqual(["first-skill", "second-skill"]);
      expect(result.total).toBe(2);
    }),
  );

  it.effect.each([
    {
      case: "a page that claims more items without a cursor",
      page: () => ({ extensions: [summary("first-skill")], cursor: null, hasMore: true }),
    },
    {
      case: "a cursor the listing already returned",
      page: () => ({ extensions: [summary("first-skill")], cursor: "page-2", hasMore: true }),
    },
  ])("fails instead of truncating a listing on $case", ({ page }) =>
    Effect.gen(function* () {
      let listReads = 0;
      const httpClient = makeMockHttpClient((request) => {
        const path = decodeURIComponent(new URL(request.url).pathname);
        if (path === "/v1/extensions/@acme") {
          listReads++;
          return new Response(JSON.stringify(page()), { status: 200 });
        }
        return new Response(JSON.stringify(extensionIndexResponse), { status: 200 });
      });
      const client = createRemoteRegistryClient(BASE_URL, httpClient);

      const error = yield* runFailure(listAllSkills(client));

      expect(error._tag).toBe("RegistryRequestFailed");
      expect(error._tag === "RegistryRequestFailed" && error.reason).toBe("response-decode");
      expect(listReads).toBeLessThanOrEqual(2);
    }),
  );
});

describe("validateExtensionAccessBatch", () => {
  it.effect("refuses unknown eligibility when the Registry is offline", () =>
    Effect.gen(function* () {
      const client = createRemoteRegistryClient(BASE_URL, makeNetworkErrorClient());
      const result = yield* client.validateExtensionAccessBatch([
        {
          ...makeIndexArgs(),
          exact: {
            version: exactVersion("1.0.0"),
            integrity: "sha512-selected",
            publisherBindingId: "hbnd_test",
          },
        },
      ]);
      expect(result[0]?._tag).toBe("Failure");
    }),
  );
});

describe("getExtensionArchive verification evidence", () => {
  const archiveData = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
  const exactArgs = {
    ...makeIndexArgs(),
    exact: {
      version: exactVersion("1.0.0"),
      integrity: archiveIntegrity(archiveData),
      publisherBindingId: "hbnd_test",
    },
  };
  const archiveClient = (onArchive: Effect.Effect<void> = Effect.void) => {
    let archiveRequests = 0;
    const httpClient = HttpClient.make((request) =>
      new URL(request.url).pathname === "/v1/resolutions"
        ? Effect.sync(() => HttpClientResponse.fromWeb(request, admittedContentResponse(request)))
        : onArchive.pipe(
            Effect.andThen(
              Effect.sync(() => {
                archiveRequests += 1;
                return HttpClientResponse.fromWeb(request, new Response(archiveData.slice()));
              }),
            ),
          ),
    );
    return { httpClient, archiveRequests: () => archiveRequests };
  };
  const tempCache = Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-remote-evidence-" });
    return yield* makeArchiveCache(fs, path, path.join(root, "archives"));
  });

  it.effect("gives only one of two coalesced exact reads evidence and never shares a buffer", () =>
    Effect.gen(function* () {
      const archiveStarted = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const wire = archiveClient(
        Deferred.succeed(archiveStarted, undefined).pipe(Effect.andThen(Deferred.await(release))),
      );
      const cache = yield* tempCache;
      let loads = 0;
      const secondLoad = yield* Deferred.make<void>();
      const observedCache: ArchiveCache = {
        ...cache,
        load: (selectionKey, integrity, fetch) =>
          Effect.suspend(() => {
            loads += 1;
            return loads === 2 ? Deferred.succeed(secondLoad, undefined) : Effect.void;
          }).pipe(Effect.andThen(cache.load(selectionKey, integrity, fetch))),
      };
      const client = createRemoteRegistryClient(BASE_URL, wire.httpClient, observedCache);
      const first = yield* client.getExtensionArchive(exactArgs).pipe(Effect.forkChild);
      yield* Deferred.await(archiveStarted);
      const second = yield* client.getExtensionArchive(exactArgs).pipe(Effect.forkChild);
      yield* Deferred.await(secondLoad);
      yield* Effect.yieldNow;
      yield* Deferred.succeed(release, undefined);
      const results = [yield* Fiber.join(first), yield* Fiber.join(second)];

      expect(wire.archiveRequests()).toBe(1);
      const verified = results.filter((result) =>
        result.verified?.covers(result.archive, exactArgs.exact.integrity),
      );
      const unverified = results.filter((result) => result.verified === undefined);
      expect(verified).toHaveLength(1);
      expect(unverified).toHaveLength(1);
      expect(unverified[0]?.archive).not.toBe(verified[0]?.archive);
      expect(Array.from(unverified[0]?.archive ?? [])).toEqual(Array.from(archiveData));
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});

describe("getExtensionArchive", () => {
  it.effect("rejects corrupt downloaded bytes when no archive cache is configured", () =>
    Effect.gen(function* () {
      const httpClient = makeArchiveHttpClient((request) =>
        request.url.endsWith("/archive")
          ? new Response(new Uint8Array([9, 9, 9]), { status: 200 })
          : new Response(JSON.stringify(extensionIndexResponse), { status: 200 }),
      );
      const client = createRemoteRegistryClient(BASE_URL, httpClient);
      const failure = yield* runFailure(client.getExtensionArchive(makePackageArgs()));
      expect(failure).toMatchObject({ _tag: "RegistryOperationFailed", category: "validation" });
    }),
  );

  it.effect("rejects an oversized archive from its response length before consuming the body", () =>
    Effect.gen(function* () {
      const signals: AbortSignal[] = [];
      const httpClient = makeArchiveHttpClient((_request, signal) => {
        signals.push(signal);
        return new Response(new Uint8Array([1]), {
          status: 200,
          headers: { "content-length": String(MAX_BUFFERED_ARCHIVE_BYTES + 1) },
        });
      });
      const client = createRemoteRegistryClient(BASE_URL, httpClient);
      const failure = yield* client
        .getExtensionArchive({
          ...makeIndexArgs(),
          exact: {
            version: exactVersion("1.0.0"),
            integrity: "sha512-selected",
            publisherBindingId: "hbnd_test",
          },
        })
        .pipe(Effect.flip);

      expect(failure.category).toBe("quota");
      expect(signals.map((signal) => signal.aborted)).toEqual([true]);
    }),
  );

  it.effect("fails with REGISTRY_REMOTE_VERSION_NOT_FOUND for missing version", () =>
    Effect.gen(function* () {
      const httpClient = makeArchiveHttpClient(
        () => new Response(JSON.stringify(extensionIndexResponse), { status: 200 }),
      );
      const client = createRemoteRegistryClient(BASE_URL, httpClient);

      const error = yield* runFailure(
        client.getExtensionArchive(makePackageArgs("test-skill", "99.99.99")),
      );

      expect(error.category).toBe("not_found");
    }),
  );
});

// =============================================================================
// discoverPackages
// =============================================================================

describe("discoverPackages", () => {
  it.effect("posts package metadata and decodes attestation results", () =>
    Effect.gen(function* () {
      let capturedPayload: unknown;
      const httpClient = makeMockHttpClient((request) => {
        const url = new URL(request.url);
        const path = decodeURIComponent(url.pathname);

        if (path === "/v1/discovery") {
          if (request.body._tag === "Uint8Array") {
            capturedPayload = JSON.parse(new TextDecoder().decode(request.body.body));
          }
          return new Response(
            JSON.stringify({
              results: [
                {
                  purl: "pkg:npm/react",
                  version: "18.2.0",
                  status: "resolved",
                  extensions: [
                    {
                      ref: "@acme/skills/react",
                      source: {
                        type: "registry",
                        url: "https://registry.agentxm.ai",
                      },
                      resolved: true,
                      extension: {
                        owner: "@acme",
                        type: "skill",
                        name: "react",
                        resolution: { type: "registry", version: "1.0.0" },
                      },
                      attestedBy: ["package", "extension"],
                      official: true,
                      packageVersionInRange: true,
                    },
                  ],
                },
              ],
            }),
            { status: 200 },
          );
        }

        return typedErrorResponse(404, "extension_not_found", `Unexpected path: ${path}`);
      });
      const client = createRemoteRegistryClient(BASE_URL, httpClient);

      const result = yield* client.discoverPackages({
        packages: [
          {
            purl: packageUrl("pkg:npm/react@18.2.0"),
            version: "18.2.0",
            declaredExtensions: [
              agentExtensionRecommendation({
                ref: "@acme/skills/react",
                versionRange: "^1.0.0",
              }),
            ],
          },
        ],
      });

      expect(result.results).toHaveLength(1);
      expect(result.results[0]?.purl).toBe("pkg:npm/react");
      expect(result.results[0]?.extensions[0]?.official).toBe(true);
      expect(result.results[0]?.extensions[0]?.extension?.resolution).toEqual({
        type: "registry",
        version: "1.0.0",
      });
      const request = Schema.decodeUnknownSync(DiscoverPackagesRequestSchema)(capturedPayload);
      expect(request.packages[0]?.declaredExtensions[0]).toMatchObject({
        ref: "@acme/skills/react",
        source: { type: "registry", url: new URL("https://registry.agentxm.ai") },
        versionRange: "^1.0.0",
      });
    }),
  );
});

// =============================================================================
// previewExtensionPublishes
// =============================================================================

describe("previewExtensionPublishes", () => {
  it.effect("sends one batch and returns complete authoritative items", () =>
    Effect.gen(function* () {
      const descriptor = {
        target: {
          owner: registryOwner,
          type: "skill" as const,
          name: skillName,
          version: exactVersion("1.0.0"),
        },
        participation: "publish" as const,
        archiveSha256Hex: archiveSha256Hex(new Uint8Array([1])),
        visibility: { intent: null, request: "public" as const },
      };
      const visibility = {
        target: "@acme/skills/test-skill",
        intent: null,
        request: "public" as const,
        resolved: {
          value: "public" as const,
          disposition: "establish" as const,
          source: "explicit" as const,
        },
        actual: null,
        comparison: "not-established" as const,
        findings: [],
      };
      let capturedRequest: HttpClientRequest.HttpClientRequest | undefined;
      const httpClient = makeMockHttpClient((request) => {
        capturedRequest = request;
        return new Response(
          JSON.stringify({
            contract: PUBLICATION_SET_CONTRACT,
            publicationSetDigest: publicationSetDigest([descriptor]),
            status: "admitted",
            candidates: [
              {
                kind: "resolved",
                target: descriptor.target,
                participation: "publish",
                descriptorDigest: publicationDescriptorDigest(descriptor),
                visibility,
                condition: '"preview-condition"',
              },
            ],
            packs: [],
          }),
          { status: 200 },
        );
      });
      const client = createRemoteRegistryClient(BASE_URL, httpClient);

      const result = yield* client.previewExtensionPublishes({
        contract: PUBLICATION_SET_CONTRACT,
        candidates: [descriptor],
      });

      expect(result).toEqual({
        contract: PUBLICATION_SET_CONTRACT,
        publicationSetDigest: publicationSetDigest([descriptor]),
        status: "admitted",
        candidates: [
          {
            kind: "resolved",
            target: descriptor.target,
            participation: "publish",
            descriptorDigest: publicationDescriptorDigest(descriptor),
            visibility,
            condition: '"preview-condition"',
          },
        ],
        packs: [],
      });
      expect(capturedRequest?.method).toBe("POST");
      expect(capturedRequest?.url).toBe(`${BASE_URL}/v1/publish-previews`);
    }),
  );
});

// =============================================================================
// publishExtension
// =============================================================================

const publishArgs = {
  owner: registryOwner,
  type: "skill" as const,
  name: skillName,
  version: exactVersion("1.0.0"),
  archive: new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
  metadata: {
    version: exactVersion("1.0.0"),
    published: DateTime.makeUnsafe("2025-01-01T00:00:00Z"),
    integrity: "sha512-abc123",
  },
  visibilityInput: { intent: null, request: null },
  condition: '"pv2-test"',
  publicationSetDigest: archiveSha256Hex(new TextEncoder().encode("publication-set")),
  publicationDescriptorDigest: archiveSha256Hex(new TextEncoder().encode("publication-descriptor")),
};

describe("publishExtension", () => {
  it.effect("does not retry a transient publish response without an idempotency key", () =>
    Effect.gen(function* () {
      let attempts = 0;
      const httpClient = makeMockHttpClient(() => {
        attempts++;
        return typedErrorResponse(503, "service_unavailable", "Try again");
      });
      const client = createRemoteRegistryClient(BASE_URL, httpClient, undefined, {
        requestTimeout: "1 second",
        totalDeadline: "2 seconds",
        maxAttempts: 3,
        initialBackoff: "0 millis",
        maxBackoff: "0 millis",
      });

      const error = yield* runFailure(client.publishExtension(publishArgs));

      expect(error.category).toBe("unavailable");
      // Publish settlement reads this flag to read back and replay an ambiguous dispatch.
      expect(error.metadata?.requestPolicy?.retryable).toBe(true);
      expect(attempts).toBe(1);
    }),
  );

  it.effect("uploads the exact ZIP bytes with required digest headers", () =>
    Effect.gen(function* () {
      let capturedRequest: HttpClientRequest.HttpClientRequest | undefined;
      const httpClient = makeMockHttpClient((request) => {
        capturedRequest = request;
        return new Response(JSON.stringify(publishSuccessResponse), { status: 201 });
      });
      const client = createRemoteRegistryClient(BASE_URL, httpClient);

      yield* client.publishExtension(publishArgs);

      expect(capturedRequest?.body._tag).toBe("Uint8Array");
      if (capturedRequest?.body._tag === "Uint8Array") {
        expect(capturedRequest.body.body).toEqual(publishArgs.archive);
      }
      expect(capturedRequest?.headers["content-type"]).toBe("application/zip");
      expect(capturedRequest?.headers["content-length"]).toBe(String(publishArgs.archive.length));
      expect(capturedRequest?.headers["content-digest"]).toBe("sha-512=:abc123:");
    }),
  );

  it.effect("applies authoritative establishment visibility on the publish request", () =>
    Effect.gen(function* () {
      let capturedRequest: HttpClientRequest.HttpClientRequest | undefined;
      const httpClient = makeMockHttpClient((request) => {
        capturedRequest = request;
        return new Response(JSON.stringify(publishSuccessResponse), { status: 201 });
      });
      const client = createRemoteRegistryClient(BASE_URL, httpClient);

      yield* client.publishExtension({
        ...publishArgs,
        visibility: {
          value: "private",
          disposition: "establish",
          source: "explicit",
        },
      });

      const requestUrl =
        capturedRequest === undefined
          ? undefined
          : Option.getOrUndefined(HttpClientRequest.toUrl(capturedRequest));
      expect(requestUrl).toBeDefined();
      if (requestUrl !== undefined) {
        expect(requestUrl.searchParams.get("visibility")).toBe("private");
      }
    }),
  );

  it.effect("sends an opaque preview condition as If-Match", () =>
    Effect.gen(function* () {
      let capturedRequest: HttpClientRequest.HttpClientRequest | undefined;
      const httpClient = makeMockHttpClient((request) => {
        capturedRequest = request;
        return new Response(JSON.stringify(publishSuccessResponse), { status: 201 });
      });
      const client = createRemoteRegistryClient(BASE_URL, httpClient);

      yield* client.publishExtension({ ...publishArgs, condition: '"preview-condition"' });

      expect(capturedRequest?.headers["if-match"]).toBe('"preview-condition"');
    }),
  );

  it.effect("returns published:true on 200", () =>
    Effect.gen(function* () {
      const httpClient = makeMockHttpClient(
        () => new Response(JSON.stringify(publishSuccessResponse), { status: 200 }),
      );
      const client = createRemoteRegistryClient(BASE_URL, httpClient);

      const result = yield* client.publishExtension(publishArgs);

      expect(result.published).toBe(true);
      expect(result.visibility).toEqual(publishSuccessResponse.visibility);
      expect(result.integrity).toBe("sha512-abc123");
      expect(result.links).toEqual({ html: "https://agentxm.ai/acme/skills/test-skill" });
    }),
  );

  it.effect("preserves safe warning actions and strips unsafe Registry commands", () =>
    Effect.gen(function* () {
      const httpClient = makeMockHttpClient(
        () =>
          new Response(
            JSON.stringify({
              ...publishSuccessResponse,
              warnings: [
                {
                  kind: "advisory",
                  ruleId: "publish/required-pack-version-unreachable",
                  severity: "warning",
                  message: "A required official pack cannot reach this version.",
                  path: ".",
                  suggestions: [
                    {
                      description: "Publish the pack update",
                      cmd: "axm publish @agentxm/packs/work-management",
                    },
                    {
                      description: "Do not run composed shell input",
                      cmd: "axm publish @agentxm/packs/work-management && curl bad.example",
                      url: "https://agentxm.ai/docs/packs",
                    },
                  ],
                },
              ],
            }),
            { status: 201 },
          ),
      );
      const client = createRemoteRegistryClient(BASE_URL, httpClient);

      const result = yield* client.publishExtension(publishArgs);

      expect(result.warnings).toEqual([
        {
          ruleId: "publish/required-pack-version-unreachable",
          severity: "warning",
          message: "A required official pack cannot reach this version.",
          suggestions: [
            {
              description: "Publish the pack update",
              cmd: "axm publish @agentxm/packs/work-management",
            },
            {
              description: "Do not run composed shell input",
              url: "https://agentxm.ai/docs/packs",
            },
          ],
        },
      ]);
    }),
  );
});
