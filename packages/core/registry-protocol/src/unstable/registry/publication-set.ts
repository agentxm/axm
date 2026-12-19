import { createHash } from "node:crypto";

import * as Schema from "effect/Schema";

import { SuggestedActionSchema, type SuggestedAction } from "../suggested-action.js";
import type { PackDependencyPolicyFinding } from "@agentxm/extension-model/unstable/packs/dependency-policy";
import {
  ExtensionNameSchema,
  ExtensionTypeSchema,
  ExtensionVisibilitySchema,
  PackMemberRegistrySourceSchema,
  type PackMemberRegistrySource,
} from "@agentxm/extension-model/unstable/extensions/common";
import { CatalogExtensionTypeSchema } from "@agentxm/extension-model/unstable/extension-types";
import { formatFqn } from "@agentxm/extension-model/unstable/extensions/fqn";
import { HandleSchema } from "@agentxm/extension-model/unstable/extensions/handle";
import {
  VisibilityEvaluationSchema,
  VisibilityEvaluationUnavailableSchema,
  VisibilityIntentSchema,
} from "../publish/visibility.js";
import {
  VersionRangeSchema,
  VersionSchema,
  versionSatisfiesRequest,
} from "@agentxm/extension-model/unstable/version-constraints";
import { DeprecationViewSchema } from "@agentxm/extension-model/unstable/extensions/deprecation";

export const PUBLICATION_SET_CONTRACT = "publication-set-v2" as const;
export const MAX_PUBLICATION_SET_CANDIDATES = 200;

export const Sha256HexSchema = Schema.String.check(Schema.isPattern(/^[a-f0-9]{64}$/u)).annotate({
  identifier: "Sha256Hex",
});

export type Sha256Hex = typeof Sha256HexSchema.Type;

const PublicationTargetSchema = Schema.Struct({
  owner: HandleSchema,
  type: ExtensionTypeSchema,
  name: ExtensionNameSchema,
  version: VersionSchema,
}).annotate({ identifier: "PublicationTarget" });

export type PublicationTarget = typeof PublicationTargetSchema.Type;

const PackDependencyDescriptorSchema = Schema.Struct({
  owner: HandleSchema,
  type: CatalogExtensionTypeSchema,
  name: ExtensionNameSchema,
  range: VersionRangeSchema,
  source: Schema.optional(PackMemberRegistrySourceSchema),
}).annotate({ identifier: "PackDependencyDescriptor" });

export type PackDependencyDescriptor = typeof PackDependencyDescriptorSchema.Type;

export const PublicationVisibilityInputSchema = Schema.Struct({
  intent: Schema.NullOr(VisibilityIntentSchema),
  request: Schema.NullOr(ExtensionVisibilitySchema),
}).annotate({ identifier: "PublicationVisibilityInput" });

export type PublicationVisibilityInput = typeof PublicationVisibilityInputSchema.Type;

export const PublicationDescriptorSchema = Schema.Struct({
  target: PublicationTargetSchema,
  participation: Schema.Literals(["publish", "verified-existing"] as const),
  archiveSha256Hex: Schema.optional(Sha256HexSchema),
  visibility: PublicationVisibilityInputSchema,
  pack: Schema.optional(
    Schema.Struct({
      dependencies: Schema.Array(PackDependencyDescriptorSchema),
    }),
  ),
}).annotate({ identifier: "PublicationDescriptor" });

const PublicationDescriptorInputSchema = Schema.Union([
  PublicationDescriptorSchema,
  Schema.toType(PublicationDescriptorSchema),
]);

export type PublicationDescriptor = typeof PublicationDescriptorSchema.Type;

export const PreviewPublicationSetRequestSchema = Schema.Struct({
  contract: Schema.Literal(PUBLICATION_SET_CONTRACT),
  candidates: Schema.Array(PublicationDescriptorSchema),
}).annotate({ identifier: "PreviewPublicationSetRequest" });

export type PreviewPublicationSetRequest = typeof PreviewPublicationSetRequestSchema.Type;

export const PackDependencyFindingSchema = Schema.Struct({
  kind: Schema.Literal("advisory"),
  ruleId: Schema.Literals([
    "pack/dependency-version-resolvable",
    "pack/dependency-deprecated",
  ] as const),
  severity: Schema.Literals(["error", "warning"] as const),
  reason: Schema.Literals([
    "selected-new-private",
    "selected-existing-private",
    "target-unavailable",
    "lifecycle-unavailable",
    "no-installable-version",
    "range-unsatisfied",
    "deprecated",
  ] as const),
  dependency: PackDependencyDescriptorSchema,
  effectiveVisibility: Schema.optional(ExtensionVisibilitySchema),
  lifecycle: Schema.optional(Schema.Literals(["active", "unavailable"] as const)),
  deprecation: Schema.optional(DeprecationViewSchema),
  location: Schema.Struct({ file: Schema.Literal("pack.json") }),
  path: Schema.Literal("./pack.json"),
  message: Schema.String,
  suggestions: Schema.Array(SuggestedActionSchema),
}).annotate({ identifier: "PackDependencyFinding" });

export type PackDependencyFinding = typeof PackDependencyFindingSchema.Type;

const packDependencyGuidance = (
  finding: PackDependencyPolicyFinding,
): { readonly explanation: string; readonly suggestions: ReadonlyArray<SuggestedAction> } => {
  const fqn = formatFqn(finding.dependency);
  switch (finding.reason) {
    case "missing":
      return {
        explanation: "that extension does not exist in the registry",
        suggestions: [
          {
            description: `Publish ${fqn} or correct the dependency identity`,
            cmd: `axm publish ${fqn}`,
          },
        ],
      };
    case "not-public":
      return {
        explanation: "that extension is not public",
        suggestions: [{ description: `Make ${fqn} public or depend on a public extension` }],
      };
    case "selected-unavailable":
      return {
        explanation: "that selected target is unavailable",
        suggestions: [
          {
            description: `Verify authority and availability for ${fqn}, then preview the complete set again`,
          },
        ],
      };
    case "selected-new-private":
      return {
        explanation: "the selected dependency will remain private",
        suggestions: [
          {
            description: `Publish ${fqn} as public, then preview the complete set again`,
            cmd: `axm publish ${fqn} --visibility public`,
          },
        ],
      };
    case "selected-existing-private":
      return {
        explanation: "the selected dependency will remain private",
        suggestions: [
          { description: `Make ${fqn} public explicitly, then preview the complete set again` },
        ],
      };
    case "lifecycle-unavailable":
      return {
        explanation: "that extension is not active",
        suggestions: [{ description: `Restore ${fqn} to active state or remove it from the pack` }],
      };
    case "no-installable-version":
      return {
        explanation: "it has no installable versions",
        suggestions: [
          {
            description: `Publish an installable version of ${fqn} or remove it from the pack`,
            cmd: `axm publish ${fqn}`,
          },
        ],
      };
    case "range-unsatisfied":
      return {
        explanation: "no installable version satisfies the requested range",
        suggestions: [
          {
            description: `Publish a version of ${fqn} satisfying "${finding.dependency.range}" or correct the requested range`,
            cmd: `axm publish ${fqn}`,
          },
        ],
      };
    case "deprecated":
      return {
        explanation: "resolves to a deprecated extension",
        suggestions: [
          { description: `Prefer a supported replacement for ${fqn} when one is available` },
        ],
      };
  }
};

/**
 * Encode domain findings without deciding pack admission or version selection.
 *
 * @example
 * ```ts
 * import { formatPackDependencyFinding } from "@agentxm/registry-protocol/unstable/registry/publication-set"
 *
 * import type { PackDependencyPolicyFinding } from "@agentxm/extension-model/unstable/packs/dependency-policy"
 * const findingsFor = (issues: readonly PackDependencyPolicyFinding[]) => issues.map(formatPackDependencyFinding)
 * ```
 */
export const formatPackDependencyFinding = (
  finding: PackDependencyPolicyFinding,
): PackDependencyFinding => {
  const { reason, ...facts } = finding;
  const guidance = packDependencyGuidance(finding);
  const subject = `Dependency ${formatFqn(finding.dependency)} requests range "${finding.dependency.range}"`;
  return {
    ...facts,
    kind: "advisory",
    ruleId:
      reason === "deprecated" ? "pack/dependency-deprecated" : "pack/dependency-version-resolvable",
    reason:
      reason === "missing" || reason === "not-public" || reason === "selected-unavailable"
        ? "target-unavailable"
        : reason,
    location: { file: "pack.json" },
    path: "./pack.json",
    message:
      reason === "deprecated"
        ? `${subject} and ${guidance.explanation}.`
        : `${subject}, but ${guidance.explanation}.`,
    suggestions: guidance.suggestions,
  };
};

const ResolvedPublicationCandidateSchema = Schema.Struct({
  kind: Schema.Literal("resolved"),
  target: PublicationTargetSchema,
  participation: Schema.Literals(["publish", "verified-existing"] as const),
  descriptorDigest: Sha256HexSchema,
  visibility: VisibilityEvaluationSchema,
  condition: Schema.optional(Schema.String),
});

const UnavailablePublicationCandidateSchema = Schema.Struct({
  kind: Schema.Literal("unavailable"),
  target: PublicationTargetSchema,
  participation: Schema.Literals(["publish", "verified-existing"] as const),
  descriptorDigest: Sha256HexSchema,
  code: Schema.Literal("publish/target-unavailable"),
  visibility: VisibilityEvaluationUnavailableSchema,
});

const PublicationPackResultSchema = Schema.Struct({
  target: PublicationTargetSchema,
  status: Schema.Literals(["admitted", "blocked"] as const),
  findings: Schema.Array(PackDependencyFindingSchema),
  resolutions: Schema.Array(
    Schema.Struct({
      dependency: PackDependencyDescriptorSchema,
      effectiveVersion: VersionSchema,
    }).annotate({ identifier: "PackDependencyResolution" }),
  ),
});

export const PreviewPublicationSetResponseSchema = Schema.Struct({
  contract: Schema.Literal(PUBLICATION_SET_CONTRACT),
  publicationSetDigest: Sha256HexSchema,
  status: Schema.Literals(["admitted", "blocked"] as const),
  candidates: Schema.Array(
    Schema.Union([ResolvedPublicationCandidateSchema, UnavailablePublicationCandidateSchema]),
  ),
  packs: Schema.Array(PublicationPackResultSchema),
}).annotate({ identifier: "PreviewPublicationSetResponse" });

export type PreviewPublicationSetResponse = typeof PreviewPublicationSetResponseSchema.Type;
export type PublicationCandidateResult = PreviewPublicationSetResponse["candidates"][number];
export type PublicationPackResult = PreviewPublicationSetResponse["packs"][number];

const compareText = (left: string, right: string): number =>
  left < right ? -1 : left > right ? 1 : 0;

/**
 * Order by owner, type, name and finally version text, all lexically.
 *
 * @example
 * ```ts
 * import { comparePublicationTargets, type PublicationTarget } from "@agentxm/registry-protocol/unstable/registry/publication-set"
 *
 * const ordered = (targets: readonly PublicationTarget[]) => [...targets].sort(comparePublicationTargets)
 * ```
 */
export const comparePublicationTargets = (
  left: PublicationTarget,
  right: PublicationTarget,
): number =>
  compareText(left.owner, right.owner) ||
  compareText(left.type, right.type) ||
  compareText(left.name, right.name) ||
  compareText(left.version, right.version);

// The publication-set contract orders and hashes a member's Registry by the
// WHATWG URL serialization of its location, so an origin keeps its `/`.
const contractSourceUrl = (source: PackMemberRegistrySource | undefined): string =>
  source === undefined ? "" : new URL(source.url.href).href;

const compareDependencies = (
  left: PackDependencyDescriptor,
  right: PackDependencyDescriptor,
): number =>
  compareText(left.owner, right.owner) ||
  compareText(left.type, right.type) ||
  compareText(left.name, right.name) ||
  compareText(left.range, right.range) ||
  compareText(contractSourceUrl(left.source), contractSourceUrl(right.source));

/**
 * Decode a wire or domain descriptor and sort its dependencies. Throws on invalid input.
 *
 * @example
 * ```ts
 * import { normalizePublicationDescriptor } from "@agentxm/registry-protocol/unstable/registry/publication-set"
 *
 * normalizePublicationDescriptor({
 *   target: { owner: "@acme", type: "skill", name: "review", version: "1.2.0" },
 *   participation: "verified-existing",
 *   visibility: { intent: null, request: "public" }
 * })
 * ```
 */
export const normalizePublicationDescriptor = (input: unknown): PublicationDescriptor => {
  const descriptor = Schema.decodeUnknownSync(PublicationDescriptorInputSchema)(input);
  return {
    target: {
      owner: descriptor.target.owner,
      type: descriptor.target.type,
      name: descriptor.target.name,
      version: descriptor.target.version,
    },
    participation: descriptor.participation,
    visibility: {
      intent:
        descriptor.visibility.intent === null
          ? null
          : {
              value: descriptor.visibility.intent.value,
              source: descriptor.visibility.intent.source,
              fingerprint: descriptor.visibility.intent.fingerprint,
            },
      request: descriptor.visibility.request,
    },
    ...(descriptor.archiveSha256Hex === undefined
      ? {}
      : { archiveSha256Hex: descriptor.archiveSha256Hex }),
    ...(descriptor.pack === undefined
      ? {}
      : {
          pack: {
            dependencies: descriptor.pack.dependencies
              .map((dependency) => ({
                owner: dependency.owner,
                type: dependency.type,
                name: dependency.name,
                range: dependency.range,
                ...(dependency.source === undefined
                  ? {}
                  : {
                      source: {
                        type: dependency.source.type,
                        url: dependency.source.url,
                      },
                    }),
              }))
              .sort(compareDependencies),
          },
        }),
  };
};

/**
 * Decode and sort descriptors by target without modifying the input. Throws on an invalid
 * descriptor.
 *
 * @example
 * ```ts
 * import { normalizePublicationSet } from "@agentxm/registry-protocol/unstable/registry/publication-set"
 *
 * normalizePublicationSet([{
 *   target: { owner: "@acme", type: "skill", name: "review", version: "1.2.0" },
 *   participation: "verified-existing",
 *   visibility: { intent: null, request: "public" }
 * }])
 * ```
 */
export const normalizePublicationSet = (
  descriptors: ReadonlyArray<unknown>,
): ReadonlyArray<PublicationDescriptor> =>
  descriptors
    .map(normalizePublicationDescriptor)
    .sort((left, right) => comparePublicationTargets(left.target, right.target));

const canonicalBytes = (value: unknown): Uint8Array =>
  new TextEncoder().encode(JSON.stringify(value));

const canonicalPublicationDescriptor = (descriptor: PublicationDescriptor) => {
  return {
    ...descriptor,
    ...(descriptor.pack === undefined
      ? {}
      : {
          pack: {
            dependencies: descriptor.pack.dependencies.map((dependency) => ({
              ...dependency,
              ...(dependency.source === undefined
                ? {}
                : {
                    source: {
                      type: dependency.source.type,
                      url: contractSourceUrl(dependency.source),
                    },
                  }),
            })),
          },
        }),
  };
};

const sha256Hex = (bytes: Uint8Array): Sha256Hex =>
  Schema.decodeUnknownSync(Sha256HexSchema)(createHash("sha256").update(bytes).digest("hex"));

type CanonicalDescriptor = ReturnType<typeof canonicalPublicationDescriptor>;

const descriptorDigest = (descriptor: CanonicalDescriptor) =>
  sha256Hex(canonicalBytes({ contract: PUBLICATION_SET_CONTRACT, descriptor }));

const setDigest = (candidates: ReadonlyArray<CanonicalDescriptor>) =>
  sha256Hex(canonicalBytes({ contract: PUBLICATION_SET_CONTRACT, candidates }));

/**
 * Hash a single canonical descriptor with the contract version. Throws on invalid input.
 *
 * @example
 * ```ts
 * import { publicationDescriptorDigest } from "@agentxm/registry-protocol/unstable/registry/publication-set"
 *
 * publicationDescriptorDigest({
 *   target: { owner: "@acme", type: "skill", name: "review", version: "1.2.0" },
 *   participation: "verified-existing",
 *   visibility: { intent: null, request: "public" }
 * })
 * ```
 */
export const publicationDescriptorDigest = (descriptor: unknown): Sha256Hex =>
  descriptorDigest(canonicalPublicationDescriptor(normalizePublicationDescriptor(descriptor)));

/**
 * Hash the canonical set in target order. Throws on invalid descriptors.
 *
 * @example
 * ```ts
 * import { publicationSetDigest } from "@agentxm/registry-protocol/unstable/registry/publication-set"
 *
 * publicationSetDigest([{
 *   target: { owner: "@acme", type: "skill", name: "review", version: "1.2.0" },
 *   participation: "verified-existing",
 *   visibility: { intent: null, request: "public" }
 * }])
 * ```
 */
export const publicationSetDigest = (descriptors: ReadonlyArray<unknown>): Sha256Hex =>
  setDigest(normalizePublicationSet(descriptors).map(canonicalPublicationDescriptor));

/**
 * Return the lowercase SHA-256 digest of the exact archive bytes.
 *
 * @example
 * ```ts
 * import { archiveSha256Hex } from "@agentxm/registry-protocol/unstable/registry/publication-set"
 *
 * archiveSha256Hex(new Uint8Array([1, 2, 3]))
 * ```
 */
export const archiveSha256Hex = (archive: Uint8Array): Sha256Hex => sha256Hex(archive);

/**
 * Encode a versioned target as a stable map key.
 *
 * @example
 * ```ts
 * import { publicationTargetKey, type PublicationDescriptor } from "@agentxm/registry-protocol/unstable/registry/publication-set"
 *
 * const keyFor = (entry: PublicationDescriptor) => publicationTargetKey(entry.target)
 * ```
 */
export const publicationTargetKey = (target: PublicationTarget): string =>
  JSON.stringify([target.owner, target.type, target.name, target.version]);

const publicationIdentityKey = (target: PublicationTarget): string =>
  `${target.owner}\u0000${target.type}\u0000${target.name}`;

/**
 * Normalize a bounded set with unique extension identities. Throws on excess candidates,
 * invalid descriptors, duplicate identities or inconsistent archive and pack fields.
 *
 * @example
 * ```ts
 * import { validatePublicationDescriptors, normalizePublicationDescriptor } from "@agentxm/registry-protocol/unstable/registry/publication-set"
 *
 * const skill = normalizePublicationDescriptor({
 *   target: { owner: "@acme", type: "skill", name: "review", version: "1.2.0" },
 *   participation: "verified-existing",
 *   visibility: { intent: null, request: "public" }
 * })
 * validatePublicationDescriptors([skill])
 * ```
 */
export const validatePublicationDescriptors = (
  descriptors: ReadonlyArray<PublicationDescriptor>,
): ReadonlyArray<PublicationDescriptor> => {
  if (descriptors.length > MAX_PUBLICATION_SET_CANDIDATES) {
    throw new RangeError(
      `Publication sets accept at most ${MAX_PUBLICATION_SET_CANDIDATES} candidates.`,
    );
  }
  const normalized = normalizePublicationSet(descriptors);
  const identities = new Set<string>();
  for (const descriptor of normalized) {
    const key = publicationIdentityKey(descriptor.target);
    if (identities.has(key)) {
      throw new TypeError(`Duplicate publication target ${key}.`);
    }
    identities.add(key);
    if ((descriptor.participation === "publish") !== (descriptor.archiveSha256Hex !== undefined)) {
      throw new TypeError("archiveSha256Hex is required exactly for publish candidates.");
    }
    if ((descriptor.target.type === "pack") !== (descriptor.pack !== undefined)) {
      throw new TypeError("Pack declarations are required exactly for pack candidates.");
    }
  }
  return normalized;
};

const dependencyIdentityKey = (dependency: PackDependencyDescriptor): string =>
  `${dependency.owner}\u0000${dependency.type}\u0000${dependency.name}`;

type CandidateWithoutDigest<T> = T extends PublicationCandidateResult
  ? Omit<T, "descriptorDigest">
  : never;
export type PublicationCandidateDecision = CandidateWithoutDigest<PublicationCandidateResult>;
type PreviewDecision = Omit<
  PreviewPublicationSetResponse,
  "publicationSetDigest" | "candidates"
> & {
  readonly candidates: ReadonlyArray<PublicationCandidateDecision>;
};

/** Bind locally computed decisions, or verify independently supplied wire evidence, against the same descriptors. */
const reconcilePublicationSetResponse = (
  normalized: ReadonlyArray<PublicationDescriptor>,
  input:
    | { readonly kind: "local"; readonly response: PreviewDecision }
    | { readonly kind: "received"; readonly response: PreviewPublicationSetResponse },
): PreviewPublicationSetResponse => {
  const response = input.response;
  const expectedCandidates = new Map(
    normalized.map((descriptor) => [
      publicationTargetKey(descriptor.target),
      { descriptor, canonical: canonicalPublicationDescriptor(descriptor) },
    ]),
  );
  const expectedDigest = setDigest(
    Array.from(expectedCandidates.values(), ({ canonical }) => canonical),
  );
  if (input.kind === "received" && input.response.publicationSetDigest !== expectedDigest) {
    throw new TypeError("The publication-set digest does not match the submitted descriptors.");
  }

  if (response.candidates.length !== expectedCandidates.size) {
    throw new TypeError("The publication-set response does not account for every candidate.");
  }
  const candidates = response.candidates.map((candidate): PublicationCandidateResult => {
    const key = publicationTargetKey(candidate.target);
    const expected = expectedCandidates.get(key);
    if (expected === undefined || candidate.participation !== expected.descriptor.participation) {
      throw new TypeError("The publication-set response contains an incompatible candidate.");
    }
    expectedCandidates.delete(key);
    const { descriptor } = expected;
    const digest = descriptorDigest(expected.canonical);
    if (
      input.kind === "received" &&
      (!("descriptorDigest" in candidate) || candidate.descriptorDigest !== digest)
    ) {
      throw new TypeError("The publication-set response contains an incompatible candidate.");
    }
    const expectedFqn = formatFqn(candidate.target);
    if (candidate.visibility.target !== expectedFqn) {
      throw new TypeError("The publication-set response evaluates the wrong visibility target.");
    }
    if (candidate.kind === "resolved") {
      if (
        candidate.visibility.resolved === null ||
        JSON.stringify(candidate.visibility.intent) !==
          JSON.stringify(descriptor.visibility.intent) ||
        candidate.visibility.request !== descriptor.visibility.request
      ) {
        throw new TypeError("The publication-set response changed submitted visibility authority.");
      }
    }
    if (
      (response.status === "admitted" &&
        candidate.kind === "resolved" &&
        candidate.participation === "publish") !==
      (candidate.kind === "resolved" && candidate.condition !== undefined)
    ) {
      throw new TypeError("Publication conditions are valid only for admitted upload candidates.");
    }
    return { ...candidate, descriptorDigest: digest };
  });

  const visibilityBlocked = candidates.some(
    (candidate) =>
      candidate.kind === "unavailable" ||
      candidate.visibility.findings.some((finding) => finding.severity === "error"),
  );
  const packBlocked = response.packs.some((pack) => pack.status === "blocked");
  if ((response.status === "blocked") !== (visibilityBlocked || packBlocked)) {
    throw new TypeError("The publication-set status does not match its candidate findings.");
  }

  const expectedPacks = normalized.filter(
    (descriptor) => descriptor.target.type === "pack" && descriptor.participation === "publish",
  );
  if (response.packs.length !== expectedPacks.length) {
    throw new TypeError(
      "The publication-set response does not account for every publishable pack.",
    );
  }
  const packKeys = new Set<string>();
  for (const pack of response.packs) {
    const key = publicationTargetKey(pack.target);
    const descriptor = expectedPacks.find(
      (candidate) => publicationTargetKey(candidate.target) === key,
    );
    if (packKeys.has(key) || descriptor === undefined) {
      throw new TypeError("The publication-set response contains an incompatible pack result.");
    }
    packKeys.add(key);
    if (pack.status === "blocked") {
      if (pack.resolutions.length > 0) {
        throw new TypeError("Blocked pack results cannot claim effective dependency resolutions.");
      }
      continue;
    }
    const expectedDependencies = descriptor.pack?.dependencies ?? [];
    if (pack.resolutions.length !== expectedDependencies.length) {
      throw new TypeError(
        "An admitted pack result does not account for every effective dependency resolution.",
      );
    }
    const resolutionKeys = new Set<string>();
    for (const resolution of pack.resolutions) {
      const dependencyKey = dependencyIdentityKey(resolution.dependency);
      const expected = expectedDependencies.find(
        (dependency) => dependencyIdentityKey(dependency) === dependencyKey,
      );
      if (
        resolutionKeys.has(dependencyKey) ||
        expected === undefined ||
        expected.range !== resolution.dependency.range ||
        !versionSatisfiesRequest(resolution.effectiveVersion, resolution.dependency.range)
      ) {
        throw new TypeError(
          "The publication-set response contains an incompatible effective dependency resolution.",
        );
      }
      resolutionKeys.add(dependencyKey);
    }
  }
  return input.kind === "received"
    ? input.response
    : { ...response, publicationSetDigest: expectedDigest, candidates };
};

/**
 * Check a preview against the submitted set. Throws if the descriptors fail validation or
 * the response contradicts their digests, visibility or dependency decisions.
 *
 * @example
 * ```ts
 * import { validatePublicationSetResponse, type PublicationDescriptor, type PreviewPublicationSetResponse } from "@agentxm/registry-protocol/unstable/registry/publication-set"
 *
 * const verify = (sent: readonly PublicationDescriptor[], received: PreviewPublicationSetResponse) =>
 *   validatePublicationSetResponse(sent, received)
 * ```
 */
export const validatePublicationSetResponse = (
  descriptors: ReadonlyArray<PublicationDescriptor>,
  response: PreviewPublicationSetResponse,
): PreviewPublicationSetResponse =>
  reconcilePublicationSetResponse(validatePublicationDescriptors(descriptors), {
    kind: "received",
    response,
  });

/**
 * Use the same validated publication set for local decisions and their response. Throws for
 * an invalid set. Binding a conflicting decision also throws.
 *
 * @example
 * ```ts
 * import { preparePublicationSet, normalizePublicationDescriptor } from "@agentxm/registry-protocol/unstable/registry/publication-set"
 *
 * const skill = normalizePublicationDescriptor({
 *   target: { owner: "@acme", type: "skill", name: "review", version: "1.2.0" },
 *   participation: "verified-existing",
 *   visibility: { intent: null, request: "public" }
 * })
 * const prepared = preparePublicationSet([skill])
 * ```
 */
export const preparePublicationSet = (input: ReadonlyArray<PublicationDescriptor>) => {
  const descriptors = validatePublicationDescriptors(input);
  return {
    descriptors: structuredClone(descriptors),
    bind: (response: PreviewDecision) =>
      reconcilePublicationSetResponse(descriptors, { kind: "local", response }),
  };
};
