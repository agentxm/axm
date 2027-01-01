import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { DiscoveryPostDiscovery200 } from "./__generated__/registry-client.js";
import { refineDiscoveryResponse } from "./discovery-response.js";

const decodeWire = Schema.decodeUnknownEffect(DiscoveryPostDiscovery200);
const registry = { type: "registry", url: "https://registry.example.test" };
const git = {
  type: "git",
  url: "https://example.test/skills.git",
  path: "review",
  revision: "main",
};
const path = { type: "path", path: "extensions/code-review" };
const identity = { owner: "@acme", type: "skill", name: "code-review" };
const resolved = {
  ref: "@acme/skills/code-review",
  source: registry,
  resolved: true,
  extension: { ...identity, resolution: { type: "registry", version: "1.2.3" } },
  attestedBy: ["package", "extension"],
  official: true,
  packageVersionInRange: true,
};
const pkg = { purl: "pkg:npm/react", version: "18.2.0", status: "resolved" };

describe("package discovery evidence", () => {
  it.effect("preserves package order, attestation and range evidence across a mixed batch", () =>
    Effect.gen(function* () {
      const unresolved = {
        ref: "@acme/skills/format",
        source: registry,
        resolved: false,
        extension: null,
        attestedBy: ["package"],
        official: false,
        packageVersionInRange: false,
      };
      const invalid = { purl: "invalid", version: "1.0.0", status: "invalid_purl", extensions: [] };
      const wire = yield* decodeWire({
        results: [{ ...pkg, extensions: [resolved, unresolved] }, invalid],
      });
      const response = yield* refineDiscoveryResponse(wire);
      const source = { type: "registry", url: new URL("https://registry.example.test") };
      expect(response.results).toEqual([
        {
          ...pkg,
          extensions: [
            { ...resolved, source },
            {
              ref: "@acme/skills/format",
              source,
              resolved: false,
              attestedBy: ["package"],
              official: false,
              packageVersionInRange: false,
            },
          ],
        },
        invalid,
      ]);
    }),
  );

  it.effect("leaves a null resolution absent even when the package version is in range", () =>
    Effect.gen(function* () {
      const entry = { ...resolved, extension: null, resolved: false, official: false };
      const wire = yield* decodeWire({ results: [{ ...pkg, extensions: [entry] }] });
      const response = yield* refineDiscoveryResponse(wire);
      const [first] = response.results[0]?.extensions ?? [];
      expect(first).toMatchObject({
        resolved: false,
        official: false,
        packageVersionInRange: true,
      });
      expect(first?.extension).toBeUndefined();
    }),
  );

  it.effect.each([
    { source: path, expected: path },
    { source: git, expected: { ...git, url: new URL("https://example.test/skills.git") } },
  ])("keeps a matched $source.type source and resolution unofficial", ({ source, expected }) =>
    Effect.gen(function* () {
      const entry = {
        ...resolved,
        source,
        extension: { ...identity, resolution: source },
        official: false,
      };
      const wire = yield* decodeWire({ results: [{ ...pkg, extensions: [entry] }] });
      const response = yield* refineDiscoveryResponse(wire);
      expect(response.results[0]?.extensions).toEqual([
        { ...entry, source: expected, extension: { ...identity, resolution: expected } },
      ]);
    }),
  );

  it.effect.each([
    { label: "an official path", source: path, resolution: path, official: true },
    { label: "an official Git reference", source: git, resolution: git, official: true },
    {
      label: "a Registry source with a path resolution",
      source: registry,
      resolution: path,
      official: true,
    },
    {
      label: "a path source with a Git resolution",
      source: path,
      resolution: git,
      official: false,
    },
  ])("refuses $label", ({ source, resolution, official }) =>
    Effect.gen(function* () {
      const invalid = { ...resolved, source, extension: { ...identity, resolution }, official };
      // A transport decoding failure cannot stand in for the client's source checks.
      const wire = yield* decodeWire({ results: [{ ...pkg, extensions: [invalid] }] });
      const failure = yield* Effect.flip(refineDiscoveryResponse(wire));
      expect(failure._tag).toBe("SchemaError");
    }),
  );
});
