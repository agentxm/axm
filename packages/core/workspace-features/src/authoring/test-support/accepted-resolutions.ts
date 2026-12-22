/**
 * Accepted external resolutions, seeded directly into the lockfile.
 *
 * Adoption's decisive claim is that taking authorship retires the accepted
 * resolution the package used to carry, and leaves every other one alone.
 * Proving that needs a real lockfile row — but not the install feature that
 * normally writes one, which authoring may not import. The row is written
 * through the same workspace-state writer an install would use, so the shape
 * is the product's, not the test's, and every extension type has one.
 *
 * @internal Test-only. Not part of the package's public API.
 */

import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";

import {
  decodeExtensionNameSync,
  decodeHandleSync,
  extensionTypeToPlural,
  type ExtensionName,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions";
import { PackManifestSchema } from "@agentxm/extension-model/unstable/packs/manifest-schema";
import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
import {
  AcceptedResolutionWriter,
  WorkspaceLocation,
  computeMaterializedTreeIntegrity,
  computePackManifestContentIdentity,
  McpSourceKey,
} from "@agentxm/workspace-kernel/workspace-state";

/** The Registry an accepted resolution in these specifications came from. */
const SPEC_REGISTRY_ENDPOINT = "https://registry.example.com/";

/**
 * The settings `sources` row that gives the Registry a declaration-time name.
 * The accepted resolution remains self-describing through the Registry URL.
 */
export const SPEC_REGISTRY_SOURCE = {
  name: "test",
  type: "registry",
  location: SPEC_REGISTRY_ENDPOINT,
} as const;

export interface AcceptedRegistryResolution {
  readonly type: ExtensionType;
  /** The owner the extension was published under, as typed. */
  readonly owner: string;
  readonly name: string;
  readonly version: string;
}

/**
 * Record an accepted Registry resolution for a package the workspace already
 * holds under its acquired root.
 */
export const seedAcceptedRegistryResolution = Effect.fn("seedAcceptedRegistryResolution")(
  function* (resolution: AcceptedRegistryResolution) {
    const accepted = yield* AcceptedResolutionWriter;
    const location = yield* WorkspaceLocation;
    const layout = yield* Ref.get(location.layout);
    const path = yield* Path.Path;
    const owner = decodeHandleSync(resolution.owner);
    const canonicalPath = path.join(
      layout.acquiredRoot,
      new URL(SPEC_REGISTRY_ENDPOINT).hostname,
      owner,
      extensionTypeToPlural[resolution.type],
      resolution.name,
    );
    const treeIntegrity = yield* computeMaterializedTreeIntegrity(canonicalPath);
    const name: ExtensionName = decodeExtensionNameSync(resolution.name);
    const shared = {
      source: { type: "registry", url: decodeRegistryEndpointSync(SPEC_REGISTRY_ENDPOINT) },
      identity: { owner, name },
      resolved: {
        version: decodeVersionSync(resolution.version),
        integrity: `sha512-${"A".repeat(86)}==`,
        publisherBindingId: "spec-publisher-binding",
      },
      treeIntegrity,
    } as const;

    switch (resolution.type) {
      case "skill":
        return yield* accepted.setAccepted("skill", resolution.name, shared);
      case "subagent":
        return yield* accepted.setAccepted("subagent", resolution.name, shared);
      case "rule":
        return yield* accepted.setAccepted("rule", resolution.name, shared);
      case "hook":
        return yield* accepted.setAccepted("hook", resolution.name, shared);
      case "knowledge":
        return yield* accepted.setAccepted("knowledge", resolution.name, shared);
      case "pack": {
        // A Pack row is flat rather than nested, and carries the manifest
        // declaration the fixture accepts alongside the tree integrity.
        const fs = yield* FileSystem.FileSystem;
        const manifest = yield* Schema.decodeUnknownEffect(
          Schema.fromJsonString(PackManifestSchema),
        )(yield* fs.readFileString(path.join(canonicalPath, "pack.json")));
        return yield* accepted.setAccepted("pack", resolution.name, {
          ...shared,
          manifestVersion: shared.resolved.version,
          manifestContentIdentity: yield* computePackManifestContentIdentity(manifest),
          dependencies: manifest.dependencies,
        });
      }
      case "mcp-server":
        return yield* accepted.setAccepted(
          "mcp-server",
          McpSourceKey.encode({
            kind: "registry",
            endpoint: decodeRegistryEndpointSync(SPEC_REGISTRY_ENDPOINT),
            owner,
            name: resolution.name,
          }),
          shared,
        );
    }
  },
);
