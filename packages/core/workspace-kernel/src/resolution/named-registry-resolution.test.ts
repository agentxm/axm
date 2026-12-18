/**
 * Named Registry target decisions under the minimum-release-age policy.
 */

import { describe, expect, it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Option from "effect/Option";

import type {
  ExtensionIndex,
  VersionEntry,
} from "@agentxm/registry-protocol/unstable/registry/schema";
import { assessNamedRegistryVersions } from "./named-registry-resolution.js";
import { exactVersion, extensionName, handle } from "../workspace-state/testing.js";

const makeVersionEntry = (overrides?: {
  readonly version?: string;
  readonly published?: string;
}): VersionEntry => ({
  version: exactVersion(overrides?.version ?? "1.0.0"),
  published: DateTime.makeUnsafe(overrides?.published ?? "2025-01-01T00:00:00Z"),
  integrity: "sha512-0000",
});

const makeIndex = (versions: ReadonlyArray<VersionEntry>): ExtensionIndex => ({
  owner: handle("@test"),
  type: "skill",
  name: extensionName("my-skill"),
  publisherBindingId: "hbnd_test",
  archival: null,
  deprecation: null,
  versions,
});

const evaluation = {
  minimumReleaseAge: Duration.hours(24),
  evaluatedAt: DateTime.makeUnsafe("2025-01-03T00:00:00Z"),
  mode: "enforce" as const,
};
const options = {
  name: "my-skill",
  type: "skill" as const,
  owner: handle("@test"),
  versionRange: Option.none<string>(),
  releaseAgeEvaluation: evaluation,
};
const heldEvidence = {
  version: "2.0.0",
  publishedAt: "2025-01-02T12:00:00.000Z",
  eligibleAt: "2025-01-03T12:00:00.000Z",
  minimumReleaseAgeSeconds: 86_400,
};

describe("assessNamedRegistryVersions", () => {
  it("holds an under-age release named by an exact request", () => {
    const { decision } = assessNamedRegistryVersions(
      makeIndex([makeVersionEntry({ version: "2.0.0", published: "2025-01-02T12:00:00Z" })]),
      { ...options, versionRange: Option.some("2.0.0") },
    );
    expect(decision.kind).toBe("policy_held");
  });

  it("preserves an accepted under-age version from the same publisher", () => {
    const { decision } = assessNamedRegistryVersions(
      makeIndex([
        makeVersionEntry({ version: "1.0.0" }),
        makeVersionEntry({ version: "1.5.0", published: "2025-01-02T12:00:00Z" }),
        makeVersionEntry({ version: "2.0.0", published: "2025-01-02T18:00:00Z" }),
      ]),
      { ...options, accepted: { version: "1.5.0", publisherBindingId: "hbnd_test" } },
    );
    expect(decision.kind).toBe("selected");
    if (decision.kind !== "selected") return;
    expect(decision.version).toBe("1.5.0");
  });

  it("does not trust an accepted version from a different publisher", () => {
    const { decision } = assessNamedRegistryVersions(
      makeIndex([
        makeVersionEntry({ version: "1.0.0" }),
        makeVersionEntry({ version: "1.5.0", published: "2025-01-02T12:00:00Z" }),
      ]),
      { ...options, accepted: { version: "1.5.0", publisherBindingId: "hbnd_other" } },
    );
    expect(decision.kind).toBe("selected");
    if (decision.kind !== "selected") return;
    expect(decision.version).toBe("1.0.0");
  });
});

describe("candidate order", () => {
  const index = makeIndex([
    makeVersionEntry({ version: "0.5.0" }),
    makeVersionEntry({ version: "1.0.0" }),
    makeVersionEntry({ version: "2.0.0", published: "2025-01-02T12:00:00Z" }),
  ]);

  it("lists eligible candidates newest first, then the held candidates", () => {
    expect(assessNamedRegistryVersions(index, options).probeCandidates).toBeUndefined();
    const official = { owner: handle("@agentxm"), name: extensionName("axm") };
    const result = assessNamedRegistryVersions(
      { ...index, ...official },
      { ...options, ...official },
    );
    expect(result.probeCandidates).toEqual([
      { version: "1.0.0", outcome: { kind: "selected" } },
      { version: "0.5.0", outcome: { kind: "selected" } },
      { version: "2.0.0", outcome: { kind: "held", candidate: heldEvidence } },
    ]);
  });
});
