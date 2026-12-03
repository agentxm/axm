/**
 * Behavioral tests for the official AXM skill candidate gate, composed the
 * way the application composes it: the workspace source-resolution registry provider
 * consumes `AxmSkillCandidateGateLive`, which renders verdicts from the
 * extension-resolution compatibility policy. This pins end-to-end selection
 * of a compatible candidate across the port seam.
 */

import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { createHash } from "node:crypto";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import type * as Scope from "effect/Scope";
import { describe, expect, it } from "@effect/vitest";
import { strToU8, zipSync } from "fflate";

import {
  RegistryOperationFailed,
  type RegistryClient,
  type RegistryExtensionManifest,
  type GetExtensionsByOwnerResponse,
} from "@agentxm/registry-client";
import { type VersionEntry } from "@agentxm/registry-protocol/unstable/registry/schema";
import {
  PUBLICATION_SET_CONTRACT,
  publicationSetDigest,
} from "@agentxm/registry-protocol/unstable/registry/publication-set";
import type { RegistrySource } from "@agentxm/extension-model/unstable/sources/types";

import {
  AxmSkillCandidateGate,
  RegistryResolutionPolicy,
  createRemoteRegistrySourceHostProvider,
} from "@agentxm/workspace-kernel/sources";
import { exactVersion, extensionName, handle } from "../test-support/test-stubs.js";
import { makeAxmSkillCompatibilityPolicyLayer } from "@agentxm/cli-maintenance/official-skill/composition";
import {
  AxmSkillCandidateGateLive,
  RegistryResolutionPolicyLive,
} from "@agentxm/workspace-kernel/resolution/live";

const runEffect = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    | FileSystem.FileSystem
    | Path.Path
    | AxmSkillCandidateGate
    | RegistryResolutionPolicy
    | Scope.Scope
  >,
) =>
  effect.pipe(
    Effect.scoped,
    Effect.provide(
      Layer.mergeAll(NodeServices.layer, AxmSkillCandidateGateLive, RegistryResolutionPolicyLive),
    ),
  );

const sha512 = (data: Uint8Array): string => {
  const b64 = createHash("sha512").update(data).digest("base64");
  return `sha512-${b64}`;
};

const makeAxmSkillArchive = (version: string): Uint8Array =>
  zipSync({
    "skill.json": strToU8(
      JSON.stringify({ owner: "@agentxm", type: "skill", name: "axm", version }),
    ),
    "src/SKILL.md": strToU8(
      `---\nname: axm\ndescription: AXM guidance\nmetadata:\n  axm.sh/cli-version: "${version}"\n  axm.sh/cli-version-range: "${version}"\n---\n`,
    ),
  });

const testSource: RegistrySource = {
  type: "registry",
  name: "agentxm",
  location: decodeRegistryEndpointSync("file:///tmp/test-registry"),
  owner: Option.none(),
};

const makeVersionEntry = (version: string, integrity: string): VersionEntry => ({
  version: exactVersion(version),
  published: DateTime.makeUnsafe("2025-01-01T00:00:00Z"),
  integrity,
});

const toResult = (
  extensions: ReadonlyArray<RegistryExtensionManifest>,
): GetExtensionsByOwnerResponse => ({
  extensions,
  indexes: [],
  total: extensions.length,
});

/** Create a mock RegistryClient with controllable return values. */
const createMockClient = (overrides?: Partial<RegistryClient>): RegistryClient => ({
  selectMany: () => Effect.die("Unexpected batch selection"),
  validateExtensionAccessBatch: () =>
    Effect.die("Unexpected exact-access validation in built-in skill candidate test"),
  withAccessibleContent: () =>
    Effect.die("Unexpected content admission in built-in skill candidate test"),
  getExtensionsByScope: () => Effect.succeed(toResult([])),
  ownerExists: () => Effect.succeed({ exists: false }),
  getExtensionIndex: () => Effect.succeed(Option.none()),
  getExactExtensionVersion: () => Effect.succeed(Option.none()),
  getExtensionPackage: () =>
    Effect.fail(
      new RegistryOperationFailed({
        category: "internal",
        detail: "not implemented",
      }),
    ),
  publishExtension: (args) =>
    Effect.succeed({
      published: true,
      owner: args.owner,
      type: args.type,
      name: args.name,
      version: args.version,
      integrity: args.metadata.integrity,
      status: "available",
      visibility:
        args.visibility ??
        ({ value: "public", disposition: "establish", source: "platform" } as const),
      warnings: [],
    } as const),
  previewExtensionPublishes: (args) =>
    Effect.succeed({
      contract: PUBLICATION_SET_CONTRACT,
      publicationSetDigest: publicationSetDigest(args.candidates),
      status: "admitted",
      candidates: [],
      packs: [],
    }),
  getExtensionVisibility: () =>
    Effect.fail(
      new RegistryOperationFailed({
        category: "internal",
        detail: "not implemented",
      }),
    ),
  updateExtensionVisibility: () =>
    Effect.fail(
      new RegistryOperationFailed({
        category: "internal",
        detail: "not implemented",
      }),
    ),
  extensionExists: () => Effect.succeed({ exists: false }),
  discoverPackages: () => Effect.succeed({ results: [] }),
  ...overrides,
});

describe("official AXM skill gate through registry resolution", () => {
  it.effect("selects the newest compatible official AXM skill candidate", () => {
    const older = makeAxmSkillArchive("1.0.0");
    const newer = makeAxmSkillArchive("2.0.0");
    const provider = createRemoteRegistrySourceHostProvider(
      createMockClient({
        getExtensionIndex: () =>
          Effect.succeed(
            Option.some({
              owner: handle("@agentxm"),
              type: "skill",
              name: extensionName("axm"),
              publisherBindingId: "hbnd_agentxm",
              archival: null,
              deprecation: null,
              versions: [
                makeVersionEntry("1.0.0", sha512(older)),
                makeVersionEntry("2.0.0", sha512(newer)),
              ],
            }),
          ),
        getExtensionPackage: (args) =>
          Effect.succeed({ archive: args.exact?.version === "2.0.0" ? newer : older }),
      }),
    );

    return runEffect(
      provider
        .resolveNamed(testSource, {
          name: "axm",
          type: "skill",
          owner: handle("@agentxm"),
          versionRange: Option.none(),
          releaseAgeEvaluation: {
            minimumReleaseAge: Duration.hours(24),
            evaluatedAt: DateTime.makeUnsafe("2025-01-03T00:00:00Z"),
            mode: "enforce",
          },
        })
        .pipe(
          Effect.tap((result) =>
            Effect.sync(() => {
              expect(result.kind).toBe("selected");
              if (result.kind === "selected") expect(result.ref.version).toBe("1.0.0");
            }),
          ),
          Effect.provide(makeAxmSkillCompatibilityPolicyLayer("1.0.0")),
        ),
    );
  });
});
