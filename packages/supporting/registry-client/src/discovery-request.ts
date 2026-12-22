/**
 * Request vocabulary shared by the file and HTTP registry transports: the
 * extension types a registry holds, and the package and declaration forms
 * package discovery compares.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Schema from "effect/Schema";
import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions";
import {
  extensionTypesInstallableFrom,
  parseExtensionFqnParts,
  toExtensionTypePlural,
} from "@agentxm/extension-model/unstable/extensions/common";
import {
  PackageUrlSchema,
  type PackageUrlParts,
} from "@agentxm/extension-model/unstable/packaging/package-url";
import {
  AGENTXM_REGISTRY_URL,
  RegistryDiscoveryRecommendationSchema,
  type RegistryDiscoveryRecommendation,
  type RegistryDiscoverySource,
} from "@agentxm/extension-model/unstable/recommendations/agent-extensions";

/**
 * Every extension type a registry holds, in the model's display order. A
 * request that names no type covers all of them on both transports.
 */
export const registryExtensionTypes: ReadonlyArray<ExtensionType> =
  extensionTypesInstallableFrom("registry");

const isWireRecommendation = Schema.is(RegistryDiscoveryRecommendationSchema);
const encodePackageUrl = Schema.encodeSync(PackageUrlSchema);

/** Encode a package's identity for discovery, leaving its version to the request's own field. */
export const discoveryPackageUrl = (parts: PackageUrlParts): string =>
  encodePackageUrl({
    type: parts.type,
    name: parts.name,
    ...(parts.namespace === undefined ? {} : { namespace: parts.namespace }),
    ...(parts.qualifiers === undefined ? {} : { qualifiers: parts.qualifiers }),
    ...(parts.subpath === undefined ? {} : { subpath: parts.subpath }),
  });

/**
 * Normalize a package's extension declaration to the reference discovery
 * matches on. `toSource` gives the source the form the transport needs. A
 * declaration whose reference does not parse returns undefined.
 */
export const declaredExtensionDiscoveryRef = <Source>(
  value: RegistryDiscoveryRecommendation,
  toSource: (source: RegistryDiscoverySource) => Source,
) => {
  if (!isWireRecommendation(value)) return undefined;
  const parts = parseExtensionFqnParts(value.ref);
  if (parts === undefined) {
    return undefined;
  }

  return {
    ref: `${parts.owner}/${toExtensionTypePlural(parts.type)}/${parts.name}`,
    source: toSource(
      value.source ?? { type: "registry" as const, url: new URL(AGENTXM_REGISTRY_URL) },
    ),
    ...(value.versionRange === undefined ? {} : { versionRange: value.versionRange }),
  };
};
