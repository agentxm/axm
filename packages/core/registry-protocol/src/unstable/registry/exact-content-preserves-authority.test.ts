import { describe, expect, it } from "@effect/vitest";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import {
  decodeResolutionRequestBody,
  ExactContentRequestSchema,
  ExactContentResponseSchema,
  exactContentResponseMatchesRequest,
} from "./resolutions.js";

const item = (key: string) => ({
  key,
  identity: { owner: "@acme", type: "skill", name: "review" },
  expectedPublisherBinding: "hbnd_example",
  accepted: { version: "1.2.3", integrity: "sha512-accepted" },
});
const first = item("first");
const second = {
  key: "second",
  identity: { owner: "@tools", type: "hook", name: "format" },
  expectedPublisherBinding: "hbnd_tools",
  accepted: { version: "2.0.0", integrity: "sha512-tools" },
};
const envelope = (items: ReadonlyArray<unknown>) => ({
  schemaVersion: 2,
  purpose: "authorize-exact",
  items,
});
const observedAt = "2026-11-13T12:00:00Z";
const allowed = (submitted: typeof first) => ({
  key: submitted.key,
  outcome: "allowed",
  identity: submitted.identity,
  publisherBindingId: submitted.expectedPublisherBinding,
  accepted: submitted.accepted,
  yanked: true,
  observedAt,
});
const response = (results: ReadonlyArray<unknown>) =>
  Schema.decodeUnknownSync(ExactContentResponseSchema)(
    {
      schemaVersion: 2,
      purpose: "authorize-exact",
      observedAt,
      results,
    },
    { onExcessProperty: "error" },
  );
const request = Schema.decodeUnknownSync(ExactContentRequestSchema)(envelope([first, second]));
const matches = (results: ReadonlyArray<unknown>) =>
  exactContentResponseMatchesRequest(request, response(results));
const decode = (value: unknown) =>
  decodeResolutionRequestBody(new TextEncoder().encode(JSON.stringify(value)));

describe("exact content authorization evidence", () => {
  it("matches reordered allowances to each key, including exact yanked content", () => {
    expect(matches([allowed(second), allowed(first)])).toBe(true);
  });

  it("keeps independent outcomes for two keys requesting the same release", () => {
    const repeated = Schema.decodeUnknownSync(ExactContentRequestSchema)(
      envelope([first, item("second")]),
    );
    const received = response([{ key: "second", outcome: "unavailable" }, allowed(first)]);
    expect(exactContentResponseMatchesRequest(repeated, received)).toBe(true);
  });

  it.each([
    { problem: "missing", results: [allowed(first)] },
    { problem: "extra", results: [allowed(first), allowed(second), allowed(item("third"))] },
    { problem: "duplicate", results: [allowed(first), allowed(first)] },
    { problem: "unsolicited", results: [allowed(first), allowed(item("third"))] },
    {
      problem: "swapped",
      results: [
        { ...allowed(first), key: "second" },
        { ...allowed(second), key: "first" },
      ],
    },
  ])("rejects $problem caller keys", ({ results }) => {
    expect(matches(results)).toBe(false);
  });

  it.each([
    { field: "owner", change: { identity: { ...first.identity, owner: "@other" } } },
    { field: "type", change: { identity: { ...first.identity, type: "hook" } } },
    { field: "name", change: { identity: { ...first.identity, name: "other" } } },
    { field: "publisher", change: { publisherBindingId: "hbnd_other" } },
    { field: "version", change: { accepted: { ...first.accepted, version: "1.2.4" } } },
    { field: "integrity", change: { accepted: { ...first.accepted, integrity: "sha512-other" } } },
  ])("rejects an allowance with a different $field", ({ change }) => {
    expect(matches([{ ...allowed(first), ...change }, allowed(second)])).toBe(false);
  });

  it.each([1, 100])("accepts %i distinct caller keys for one release", (count) => {
    const body = envelope(Array.from({ length: count }, (_, i) => item(String(i))));
    expect(decode(body)).toEqual(Result.succeed(body));
  });

  it("identifies legacy schema versions separately from invalid items", () => {
    const legacy = decode({ ...envelope([first]), schemaVersion: 1 });
    expect(Result.isFailure(legacy) && legacy.failure.code).toBe("unsupported-schema-version");
  });

  it.each([
    { problem: "mixed purpose", items: [{ ...first, purpose: "restore-exact" }] },
    { problem: "known revision", items: [{ ...first, knownRevision: "old" }] },
    {
      problem: "continuation",
      items: [{ ...first, continuation: { token: "next", revision: "old" } }],
    },
    { problem: "missing publisher", items: [{ ...first, expectedPublisherBinding: undefined }] },
    { problem: "duplicate keys", items: [first, first] },
    { problem: "empty batch", items: [] },
    { problem: "oversized batch", items: Array.from({ length: 101 }, (_, i) => item(String(i))) },
    { problem: "NUL", items: [item("nul\u0000key")] },
    { problem: "unpaired surrogate", items: [item("surrogate\uD800")] },
  ])("rejects an authorization request with $problem", ({ items }) => {
    const result = decode(envelope(items));
    expect(Result.isFailure(result) && result.failure.code).toBe("invalid-request");
  });

  it.each([
    { outcome: "unavailable" },
    { outcome: "temporarily-unavailable" },
    { outcome: "lifecycle-blocked", reason: "held" },
    { outcome: "binding-conflict", publisherBindingId: "hbnd_other" },
    { outcome: "exact-conflict", reason: "integrity-mismatch" },
    { outcome: "exact-conflict", reason: "version-unavailable" },
  ])("preserves the denial %j", (outcome) => {
    const denial = { key: "first", ...outcome };
    expect(response([denial]).results).toEqual([denial]);
  });

  it("refuses authorization leases and selection pages", () => {
    expect(() => response([{ ...allowed(first), validUntil: observedAt }])).toThrow();
    expect(() => response([{ key: "first", outcome: "metadata", page: {} }])).toThrow();
  });
});
