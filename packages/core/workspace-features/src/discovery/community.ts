/** Registry request planning stays separate from package content inspection. */
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import {
  isExtensionTypePlural,
  parseExtensionFqnParts,
  toExtensionType,
  toExtensionTypePlural,
} from "@agentxm/extension-model/unstable/extensions/common";
import {
  decodeRegistryEndpointSync,
  parseRegistryEndpoint,
  type RegistryEndpoint,
} from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import {
  AGENTXM_REGISTRY_URL,
  type RegistryDiscoveryRecommendation,
} from "@agentxm/extension-model/unstable/recommendations/agent-extensions";
import type { PackageUrlParts } from "@agentxm/extension-model/unstable/packaging/package-url";
import type {
  DiscoveryExtensionResult,
  RegistryClientFactoryService,
} from "@agentxm/registry-client";
import {
  encodePurl,
  diagnostic,
  type Dependency,
  type DeclaredRecommendation,
  type Diagnostic,
  type DiscoverResultEntry,
} from "./discovery-model.js";

const canonical = decodeRegistryEndpointSync(AGENTXM_REGISTRY_URL);

export class InvalidCommunityRequest extends Schema.TaggedError<InvalidCommunityRequest>()(
  "InvalidCommunityRequest",
  { detail: Schema.String },
) {}

const select = Effect.fn("discover.selectCommunity")(function* (
  packages: readonly Dependency[],
  selectors: readonly string[],
) {
  const selected = new Set<Dependency>();
  for (const selector of selectors) {
    const matches = packages.filter(
      (pkg) =>
        pkg.content !== undefined &&
        pkg.keys.some((key) => key === selector || `${pkg.purl.type}:${key}` === selector),
    );
    const [match] = matches;
    if (matches.length !== 1 || match === undefined) {
      return yield* new InvalidCommunityRequest({
        detail:
          matches.length > 1
            ? "Ambiguous Community dependency. Qualify its key with the ecosystem, for example npm:widgets."
            : "Unknown or unavailable Community dependency. Choose a directly installed dependency key.",
      });
    }
    selected.add(match);
  }
  return selected;
});

const endpointOf = (claim: DeclaredRecommendation) => {
  if (claim.source.type !== "registry") return undefined;
  const endpoint = parseRegistryEndpoint(claim.source.url.href);
  return Result.isFailure(endpoint) ? undefined : endpoint.success;
};

interface Query {
  readonly purl: PackageUrlParts;
  readonly version: string;
  readonly declaredExtensions: RegistryDiscoveryRecommendation[];
  readonly observations: Dependency[];
  answer?: readonly DiscoveryExtensionResult[];
}

/** Project explicitly. No local source or dependency key enters a transport. */
const declarationFor = (
  claim: DeclaredRecommendation,
): RegistryDiscoveryRecommendation | undefined => {
  const { source, declaration } = claim;
  if (source.type !== "registry") return undefined;
  return {
    ref: declaration.ref,
    source,
    ...(declaration.versionRange === undefined ? {} : { versionRange: declaration.versionRange }),
  };
};

const queryGroups = (
  packages: readonly Dependency[],
  endpoint: RegistryEndpoint,
  selected: Set<Dependency>,
  diagnostics: Diagnostic[],
) => {
  const groups = new Map<string, Query>();
  for (const pkg of packages) {
    const { version, ...purl } = pkg.purl;
    if (version === undefined) continue;
    const key = encodePurl(pkg.purl);
    const group: Query = groups.get(key) ?? {
      purl,
      version,
      declaredExtensions: [],
      observations: [],
    };
    group.observations.push(pkg);
    groups.set(key, group);
  }
  for (const [key, group] of groups) {
    const claims = group.observations.map((pkg) =>
      pkg.recommendations.filter((claim) => endpointOf(claim)?.href === endpoint.href),
    );
    const refs = new Set(claims.flatMap((list) => list.map((r) => r.ref)));
    for (const ref of refs) {
      const matches = claims.map((list) => list.filter((r) => r.ref === ref));
      const first = matches[0]?.[0];
      if (
        first === undefined ||
        !matches.every(
          (list) =>
            list.length === 1 &&
            list[0]?.declaration.versionRange === first.declaration.versionRange,
        )
      ) {
        for (const pkg of group.observations)
          diagnostics.push(
            diagnostic(
              pkg,
              "conflicting-registry-claims",
              "Verify the recommendations in each installed copy.",
            ),
          );
        continue;
      }
      const declaration = declarationFor(first);
      if (declaration !== undefined) group.declaredExtensions.push(declaration);
    }
    if (
      group.declaredExtensions.length === 0 &&
      !(endpoint.href === canonical.href && group.observations.some((pkg) => selected.has(pkg)))
    )
      groups.delete(key);
  }
  return groups;
};

const registryEntry = (
  row: DiscoveryExtensionResult,
  endpoint: RegistryEndpoint,
  claim?: DeclaredRecommendation,
): DiscoverResultEntry | undefined => {
  const parts = parseExtensionFqnParts(row.ref);
  if (parts === undefined || row.source.type !== "registry") return undefined;
  const origin = parseRegistryEndpoint(row.source.url.href);
  if (Result.isFailure(origin) || origin.success.href !== endpoint.href) return undefined;
  const { extension } = row;
  if (row.resolved !== (extension !== undefined)) return undefined;
  if (
    extension !== undefined &&
    (extension.resolution.type !== "registry" ||
      extension.name !== parts.name ||
      (extension.owner !== parts.owner && `@${extension.owner}` !== parts.owner) ||
      (isExtensionTypePlural(extension.type) ? toExtensionType(extension.type) : extension.type) !==
        parts.type)
  )
    return undefined;
  const isCanonical = endpoint.href === canonical.href;
  const reciprocal = row.attestedBy.includes("extension");
  if (row.attestedBy.includes("package") !== (claim !== undefined)) return undefined;
  if (claim === undefined && (!row.resolved || !reciprocal)) return undefined;
  const eligible = !reciprocal || row.packageVersionInRange;
  const official =
    isCanonical &&
    claim !== undefined &&
    row.resolved &&
    reciprocal &&
    row.packageVersionInRange &&
    row.official;
  const version =
    extension?.resolution.type === "registry" ? extension.resolution.version : undefined;
  const preview = eligible && isCanonical && version !== undefined;
  const reason = !row.resolved
    ? "not-found"
    : !eligible
      ? "out-of-range"
      : !isCanonical
        ? "configured-registry-name-required"
        : undefined;
  return {
    source: row.source,
    ref: row.ref,
    type: parts.type,
    resolved: row.resolved,
    extension,
    attestedBy: row.attestedBy,
    official,
    ...(reciprocal ? { packageVersionInRange: row.packageVersionInRange } : {}),
    recommended: claim !== undefined,
    embedded: false,
    declarationIndexes: claim?.indexes ?? [],
    conflicts: [],
    ...(reason === undefined ? {} : { reason }),
    previews: preview
      ? [
          [
            "axm",
            toExtensionTypePlural(parts.type),
            "install",
            `agentxm:${row.ref}@${version}`,
            "--preview",
          ],
        ]
      : [],
  };
};

const unresolved = (claim: DeclaredRecommendation, reason: string): DiscoverResultEntry => ({
  source: claim.source,
  ref: claim.ref,
  type: claim.type,
  resolved: false,
  extension: undefined,
  reason,
  attestedBy: ["package"],
  embedded: false,
  recommended: true,
  official: endpointOf(claim)?.href === canonical.href ? null : false,
  declarationIndexes: claim.indexes,
  conflicts: reason === "conflicting-registry-claims" ? [reason] : [],
  previews: [],
});

export const queryRegistries = Effect.fn("discover.registries")(function* (
  packages: readonly Dependency[],
  selectors: readonly string[],
  factory: RegistryClientFactoryService,
  diagnostics: Diagnostic[],
) {
  const selected = yield* select(packages, selectors);
  const endpoints = new Map<string, RegistryEndpoint>();
  if (selected.size > 0) endpoints.set(canonical.href, canonical);
  for (const pkg of packages)
    for (const claim of pkg.recommendations) {
      const endpoint = endpointOf(claim);
      if (endpoint !== undefined) endpoints.set(endpoint.href, endpoint);
    }
  let registryAvailable = true;
  let communityIncomplete = false;
  const queries = new Map<string, Map<string, Query>>();
  for (const endpoint of endpoints.values()) {
    const groups = queryGroups(packages, endpoint, selected, diagnostics);
    if (!groups.size) continue;
    queries.set(endpoint.href, groups);
    const inputs = Array.from(groups.values(), ({ purl, version, declaredExtensions }) => ({
      purl,
      version,
      declaredExtensions,
    }));
    const response = yield* Effect.result(
      factory
        .forEndpoint(endpoint)
        .pipe(Effect.flatMap((client) => client.discoverPackages({ packages: inputs }))),
    );
    if (Result.isFailure(response)) registryAvailable = false;
    for (const query of groups.values()) {
      const identity = encodePurl(query.purl);
      const answers = Result.isSuccess(response)
        ? response.success.results.filter(
            (answer) => answer.purl === identity && answer.version === query.version,
          )
        : [];
      if (answers.length === 1 && answers[0]?.status === "resolved")
        query.answer = answers[0].extensions;
      if (query.answer === undefined)
        for (const pkg of query.observations) {
          if (endpoint.href === canonical.href && selected.has(pkg)) communityIncomplete = true;
          diagnostics.push(
            diagnostic(
              pkg,
              Result.isFailure(response) ? "registry-unavailable" : "unconfirmed-response",
              "Retry the Registry lookup for this package.",
            ),
          );
        }
    }
  }
  const entries = (pkg: Dependency) => {
    const id = encodePurl(pkg.purl);
    const rows: DiscoverResultEntry[] = [];
    for (const claim of pkg.recommendations) {
      if (claim.source.type !== "registry") continue;
      const endpoint = endpointOf(claim);
      const group = endpoint === undefined ? undefined : queries.get(endpoint.href)?.get(id);
      const submitted = group?.declaredExtensions.some((item) => item.ref === claim.ref);
      const matches = group?.answer?.filter((row) => row.ref === claim.ref);
      const row = matches?.length === 1 ? matches[0] : undefined;
      const result =
        row !== undefined && submitted && endpoint !== undefined
          ? registryEntry(row, endpoint, claim)
          : undefined;
      rows.push(
        result ??
          unresolved(
            claim,
            endpoint === undefined
              ? "invalid-endpoint"
              : pkg.purl.version === undefined
                ? "unknown-release"
                : !submitted
                  ? "conflicting-registry-claims"
                  : "unconfirmed-response",
          ),
      );
      if (result === undefined && submitted && group?.answer !== undefined) {
        if (endpoint?.href === canonical.href && selected.has(pkg)) communityIncomplete = true;
        diagnostics.push(
          diagnostic(pkg, "unconfirmed-response", "Verify Registry response identity and origin."),
        );
      }
    }
    if (selected.has(pkg)) {
      const group = queries.get(canonical.href)?.get(id);
      const extras =
        group?.answer?.filter(
          (row) => !group.declaredExtensions.some((item) => item.ref === row.ref),
        ) ?? [];
      for (const row of extras) {
        const result = registryEntry(row, canonical);
        if (result === undefined || extras.filter((item) => item.ref === row.ref).length !== 1) {
          communityIncomplete = true;
          diagnostics.push(
            diagnostic(
              pkg,
              "unconfirmed-response",
              "Verify Community response identity and origin.",
            ),
          );
        } else rows.push(result);
      }
    }
    return rows;
  };
  const results = new Map(packages.map((pkg) => [pkg, entries(pkg)]));
  const community =
    selected.size === 0
      ? ("not-requested" as const)
      : communityIncomplete
        ? ("incomplete" as const)
        : ("complete" as const);
  return { results, registryAvailable, community };
});
