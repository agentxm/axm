import { readFileSync } from "node:fs";

import { describe, expect, it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { resolveVersionEntry } from "@agentxm/extension-model/unstable/version-constraints/version-selection";
import { VersionSchema } from "@agentxm/extension-model/unstable/version-constraints";
import { ExtensionIndexSchema } from "./schema.js";

import {
  MAX_RESOLUTION_ITEMS,
  MAX_RESOLUTION_REQUEST_BYTES,
  ResolutionMetadataRequestSchema,
  ResolutionMetadataResponseSchema,
  resolutionMetadataResponseMatchesRequest,
} from "./resolution-metadata.js";

import { decodeResolutionRequestBody } from "./resolutions.js";

const decodeRequest = Schema.decodeUnknownSync(ResolutionMetadataRequestSchema);
const decodeResponse = Schema.decodeUnknownSync(ResolutionMetadataResponseSchema);

const SelectorVectorsSchema = Schema.Struct({
  format: Schema.Literal("agentxm-resolution-metadata-vectors-v1"),
  selectionPolicyVersion: Schema.Literal("1"),
  evaluatedAt: Schema.String,
  cases: Schema.Array(
    Schema.Struct({
      name: Schema.NonEmptyString,
      source: Schema.Literals(["direct", "pack-member"] as const),
      index: ExtensionIndexSchema,
      request: Schema.Struct({
        purpose: Schema.Literals(["select", "restore-exact"] as const),
        range: Schema.String,
        minimumReleaseAgeSeconds: Schema.Number,
        acceptedIntegrity: Schema.optional(Schema.NonEmptyString),
        expectedPublisherBinding: Schema.optional(Schema.NonEmptyString),
        compatiblePackage: Schema.optional(
          Schema.Struct({ purl: Schema.NonEmptyString, version: VersionSchema }),
        ),
      }),
      expected: Schema.Struct({
        kind: Schema.Literals(["selected", "binding-conflict"] as const),
        version: Schema.optional(VersionSchema),
        warning: Schema.optional(Schema.Literal("yanked")),
        newerHeld: Schema.optional(VersionSchema),
      }),
    }),
  ),
});

const selectorVectors = Schema.decodeUnknownSync(SelectorVectorsSchema)(
  JSON.parse(
    readFileSync(new URL("../../../resolution-metadata.vectors.json", import.meta.url), "utf8"),
  ),
);

const selectItem = (key: string) => ({
  key,
  identity: { owner: "@acme", type: "skill", name: "review" },
});

const request = (items: ReadonlyArray<unknown>) => ({
  schemaVersion: 2,
  purpose: "select",
  selectionPolicyVersion: "1",
  items,
});

const evidence = {
  publisherBindingId: "hbnd_example",
  visibility: "public",
  archival: null,
  deprecation: null,
  revision: "revision-one",
  observedAt: "2026-09-22T12:00:00Z",
  validUntil: "2026-09-22T12:01:00Z",
};

const metadata = (key: string, continuation: string | null = null) => ({
  key,
  outcome: "metadata",
  page: {
    ...evidence,
    versions: [
      {
        version: "1.2.3",
        published: "2026-09-20T12:00:00Z",
        integrity: "sha512-accepted",
        dependencies: { "@acme/skills/core": "^1.0.0" },
        packages: [{ purl: "pkg:npm/%40acme/core" }],
        yankedAt: "2026-09-21T12:00:00Z",
        yankCategory: "superseded",
      },
    ],
    continuation,
  },
});

const response = (results: ReadonlyArray<unknown>) => ({
  schemaVersion: 2,
  purpose: "select",
  selectionPolicyVersion: "1",
  observedAt: "2026-09-22T12:00:00Z",
  results,
});

describe("resolution metadata batch evidence", () => {
  it.effect("publishes selector vectors for direct, pack, lifecycle and compatibility cases", () =>
    Effect.sync(() => {
      const manifest: unknown = JSON.parse(
        readFileSync(new URL("../../../package.json", import.meta.url), "utf8"),
      );
      expect(manifest).toHaveProperty(
        ["exports", "./unstable/registry/resolution-metadata.vectors.json"],
        "./resolution-metadata.vectors.json",
      );
      expect(manifest).toHaveProperty(
        "files",
        expect.arrayContaining(["resolution-metadata.vectors.json"]),
      );
      expect(selectorVectors.cases).toHaveLength(7);
      expect(new Set(selectorVectors.cases.map((entry) => entry.name)).size).toBe(7);
      expect(selectorVectors.cases.some((entry) => entry.source === "pack-member")).toBe(true);
      expect(
        selectorVectors.cases.some((entry) => entry.request.compatiblePackage !== undefined),
      ).toBe(true);
      expect(selectorVectors.cases.some((entry) => entry.expected.newerHeld !== undefined)).toBe(
        true,
      );

      for (const entry of selectorVectors.cases) {
        if (entry.expected.kind === "binding-conflict") {
          expect(entry.request.expectedPublisherBinding).not.toBe(entry.index.publisherBindingId);
          continue;
        }
        if (entry.expected.newerHeld !== undefined) continue;
        const selected = resolveVersionEntry(
          entry.index.versions,
          Option.some(entry.request.range),
        );
        expect(Option.getOrUndefined(selected)?.version).toBe(entry.expected.version);
        if (entry.expected.warning === "yanked") {
          expect(Option.getOrUndefined(selected)?.yankedAt).toBeDefined();
        }
      }
    }),
  );

  const review = selectItem("review");
  const encode = (value: unknown) => new TextEncoder().encode(JSON.stringify(value));

  it("accepts the byte limit and rejects larger bodies before parsing", () => {
    const valid = request([review]);
    const encoded = encode(valid);
    expect(decodeResolutionRequestBody(encoded)).toEqual(Result.succeed(valid));

    // JSON whitespace reaches the exact byte limit without changing the request.
    const body = new Uint8Array(MAX_RESOLUTION_REQUEST_BYTES).fill(0x20);
    body.set(encoded);
    expect(decodeResolutionRequestBody(body)).toEqual(Result.succeed(valid));

    const oversized = decodeResolutionRequestBody(new Uint8Array(MAX_RESOLUTION_REQUEST_BYTES + 1));
    expect(Result.isFailure(oversized) && oversized.failure.code).toBe("request-too-large");
  });

  it("rejects invalid UTF-8 instead of replacing bytes in an opaque key", () => {
    const body = encode(request([selectItem("!")]));
    body[body.indexOf(0x21)] = 0xff;
    const result = decodeResolutionRequestBody(body);
    expect(Result.isFailure(result) && result.failure.code).toBe("invalid-request");
  });

  const batch = (count: number) =>
    request(Array.from({ length: count }, (_, i) => selectItem(`key-${i}`)));
  const continuation = { token: "next-page", revision: "revision-one" };

  it("accepts a full batch of distinct keys", () => {
    const full = batch(MAX_RESOLUTION_ITEMS);
    expect(decodeRequest(full)).toEqual(full);
  });

  it.each([
    { problem: "duplicate keys", body: request([review, review]), code: "invalid-request" },
    { problem: "empty batch", body: request([]), code: "invalid-request" },
    { problem: "excess items", body: batch(MAX_RESOLUTION_ITEMS + 1), code: "invalid-request" },
    {
      problem: "both a conditional revision and continuation",
      body: request([{ ...review, knownRevision: "revision-one", continuation }]),
      code: "invalid-request",
    },
    {
      problem: "unsupported selection policy",
      body: { ...request([review]), selectionPolicyVersion: "2" },
      code: "unsupported-selection-policy-version",
    },
    {
      problem: "unrecognized selection policy",
      body: { ...request([review]), selectionPolicyVersion: "future" },
      code: "unsupported-selection-policy-version",
    },
    {
      problem: "legacy schema",
      body: { ...request([review]), schemaVersion: 1 },
      code: "unsupported-schema-version",
    },
  ])("rejects a request with $problem", ({ body, code }) => {
    expect(() => decodeRequest(body)).toThrow();
    const decoded = decodeResolutionRequestBody(encode(body));
    expect(Result.isFailure(decoded) && decoded.failure.code).toBe(code);
  });

  it.each([null, "next-page"])("preserves selection evidence and continuation %s", (token) => {
    const page = metadata("review", token);
    expect(decodeResponse(response([page])).results).toEqual([
      {
        ...page,
        page: {
          ...page.page,
          observedAt: DateTime.makeUnsafe(evidence.observedAt),
          validUntil: DateTime.makeUnsafe(evidence.validUntil),
          versions: page.page.versions.map((version) => ({
            ...version,
            published: DateTime.makeUnsafe(version.published),
            yankedAt: DateTime.makeUnsafe(version.yankedAt),
          })),
        },
      },
    ]);
  });

  const submitted = decodeRequest(request([selectItem("first"), selectItem("second")]));
  const first = metadata("first");
  const second = { key: "second", outcome: "unavailable" };
  it.each([
    { keys: "ordered", results: [first, second], matches: true },
    { keys: "reordered", results: [second, first], matches: true },
    { keys: "missing", results: [first], matches: false },
    { keys: "duplicate", results: [first, first], matches: false },
    { keys: "unsolicited", results: [first, metadata("unknown")], matches: false },
    { keys: "extra", results: [first, second, metadata("unknown")], matches: false },
  ])("checks $keys caller keys", ({ results, matches }) => {
    const received = decodeResponse(response(results));
    expect(resolutionMetadataResponseMatchesRequest(submitted, received)).toBe(matches);
  });

  const unchanged = { key: "review", outcome: "unchanged", ...evidence };
  const conditional = { ...review, knownRevision: "revision-one" };
  const bound = { expectedPublisherBinding: "hbnd_example" };
  const other = { expectedPublisherBinding: "hbnd_other" };
  const continued = { ...review, continuation };
  const restart = { key: "review", outcome: "restart-required", revision: "revision-two" };
  const next = metadata("review", "third-page");

  const revisionCases = [
    {
      rule: "rejects unchanged without a revision",
      item: review,
      result: unchanged,
      matches: false,
    },
    { rule: "accepts the known revision", item: conditional, result: unchanged, matches: true },
    {
      rule: "rejects another revision",
      item: { ...review, knownRevision: "revision-two" },
      result: unchanged,
      matches: false,
    },
    {
      rule: "accepts unchanged from the bound publisher",
      item: { ...conditional, ...bound },
      result: unchanged,
      matches: true,
    },
    {
      rule: "rejects unchanged from another publisher",
      item: { ...conditional, ...other },
      result: unchanged,
      matches: false,
    },
    {
      rule: "accepts metadata from the bound publisher",
      item: { ...review, ...bound },
      result: metadata("review"),
      matches: true,
    },
    {
      rule: "rejects metadata from another publisher",
      item: { ...review, ...other },
      result: metadata("review"),
      matches: false,
    },
    {
      rule: "accepts the next page on the same revision",
      item: continued,
      result: next,
      matches: true,
    },
    {
      rule: "rejects a changed page revision",
      item: continued,
      result: { ...next, page: { ...next.page, revision: "revision-two" } },
      matches: false,
    },
    {
      rule: "allows a restart during continuation",
      item: continued,
      result: restart,
      matches: true,
    },
    { rule: "rejects a restart on the first page", item: review, result: restart, matches: false },
  ];

  it.each(revisionCases)("$rule", ({ item, result, matches }) => {
    const sent = decodeRequest(request([item]));
    expect(sent.items).toEqual([item]);
    const received = decodeResponse(response([result]));
    expect(resolutionMetadataResponseMatchesRequest(sent, received)).toBe(matches);
  });

  it("checks each revision against its own key in a reordered batch", () => {
    const sent = decodeRequest(request([{ ...conditional, key: "first" }, selectItem("second")]));
    const valid = decodeResponse(response([second, { ...unchanged, key: "first" }]));
    const swapped = decodeResponse(response([{ ...unchanged, key: "second" }, first]));
    expect(resolutionMetadataResponseMatchesRequest(sent, valid)).toBe(true);
    expect(resolutionMetadataResponseMatchesRequest(sent, swapped)).toBe(false);
  });

  it("distinguishes independent outcomes from an invalid envelope", () => {
    for (const outcome of [
      { key: "review", outcome: "unavailable" },
      { key: "review", outcome: "binding-conflict", publisherBindingId: "hbnd_changed" },
    ]) {
      expect(decodeResponse(response([outcome])).results).toEqual([outcome]);
    }
    expect(decodeResponse(response([unchanged])).results).toEqual([
      {
        ...unchanged,
        observedAt: DateTime.makeUnsafe(evidence.observedAt),
        validUntil: DateTime.makeUnsafe(evidence.validUntil),
      },
    ]);
    expect(() =>
      decodeResponse(response([{ key: "review", outcome: "storage-failed" }])),
    ).toThrow();
  });
});
