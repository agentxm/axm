/**
 * Shared invariant facts for desired extension version constraints.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { publicRecoveryValue, recoveryPositional } from "../operations/index.js";

import {
  parseExtensionFqnParts,
  type ExtensionType,
} from "@agentxm/extension-model/unstable/extensions";
import type { RegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import {
  normalizeVersionRequest,
  versionSatisfiesRequest,
} from "@agentxm/extension-model/unstable/version-constraints";
import * as Option from "effect/Option";
import type {
  PackDependencyAuthority,
  PackDependencyReachability,
} from "./packs/dependency-reachability.js";
import {
  type CanonicalConstraintContributor,
  type CanonicalConstraintMismatchObservation,
  formatConstraintContributors,
  type DesiredExtensionNode,
  desiredExtensionKey,
} from "../workspace-state/index.js";

const EXTENSION_CONSTRAINT_INVARIANT_PREDICATE =
  "workspace/extension-constraints-satisfied" as const;

interface ExtensionConstraintFactContributor extends CanonicalConstraintContributor {
  readonly authority?: PackDependencyAuthority;
}

export interface ExtensionConstraintInvariantFact {
  readonly predicate: typeof EXTENSION_CONSTRAINT_INVARIANT_PREDICATE;
  readonly subject: {
    readonly type: ExtensionType;
    readonly name: string;
    readonly identity: string;
    readonly path?: string;
  };
  readonly authority: {
    readonly source: "desired-state-graph" | "prospective-publish-selection";
    readonly locator: string;
    readonly constraints: ReadonlyArray<ExtensionConstraintFactContributor>;
  };
  readonly observation: {
    readonly status: "constraint-mismatch";
    readonly acceptedVersion?: string;
    readonly observedVersion?: string;
    readonly candidateVersion?: string;
    readonly violations?: ReadonlyArray<ExtensionConstraintFactContributor>;
  };
  readonly expectation: {
    readonly status: "satisfied";
    readonly ranges: ReadonlyArray<string>;
  };
}

export interface ProspectiveExtensionConstraintCandidate {
  readonly fqn: string;
  readonly type: ExtensionType;
  readonly version: string;
  readonly dependencies?: Readonly<
    Record<
      string,
      | string
      | {
          readonly source: { readonly type: "registry"; readonly url: RegistryEndpoint };
          readonly versionRange: string;
        }
    >
  >;
}

const constraintContributorOrder = (
  left: ExtensionConstraintFactContributor,
  right: ExtensionConstraintFactContributor,
): number =>
  (left.dependingPack ?? "").localeCompare(right.dependingPack ?? "") ||
  left.range.localeCompare(right.range) ||
  left.location.localeCompare(right.location);

/**
 * Evaluate prospective selected versions against the locally represented Pack
 * constraints. Selected Pack manifests replace their current local declaration
 * for this fact evaluation, matching the state that a coordinated publication
 * would establish.
 */
export const makeProspectiveExtensionConstraintFacts = (args: {
  readonly candidates: ReadonlyArray<ProspectiveExtensionConstraintCandidate>;
  readonly reachability: ReadonlyArray<PackDependencyReachability>;
}): ReadonlyArray<ExtensionConstraintInvariantFact> => {
  const selectedPacks = new Map(
    args.candidates
      .filter((candidate) => candidate.type === "pack")
      .map((candidate) => [candidate.fqn, candidate]),
  );
  const recordsByMember = new Map<string, Array<PackDependencyReachability>>();
  for (const record of args.reachability) {
    const current = recordsByMember.get(record.memberFqn);
    if (current === undefined) recordsByMember.set(record.memberFqn, [record]);
    else current.push(record);
  }

  return args.candidates
    .filter((candidate) => candidate.type !== "pack")
    .flatMap((candidate): ReadonlyArray<ExtensionConstraintInvariantFact> => {
      const parsed = parseExtensionFqnParts(candidate.fqn);
      if (parsed === undefined || parsed.type !== candidate.type) return [];
      const constraints = (recordsByMember.get(candidate.fqn) ?? [])
        .flatMap((record): ReadonlyArray<ExtensionConstraintFactContributor> => {
          const selectedPack = selectedPacks.get(record.packFqn);
          const declaration =
            selectedPack === undefined
              ? record.constraint
              : selectedPack.dependencies?.[candidate.fqn];
          if (declaration === undefined) return [];
          const range = typeof declaration === "string" ? declaration : declaration.versionRange;
          return [
            {
              source: "pack",
              dependingPack: record.packFqn,
              range,
              location: record.manifestPath,
              authority: selectedPack === undefined ? record.packAuthority : "workspace",
            },
          ];
        })
        .sort(constraintContributorOrder);
      const violations = constraints.filter(
        (constraint) => !versionSatisfiesRequest(candidate.version, constraint.range),
      );
      if (violations.length === 0) return [];
      return [
        {
          predicate: EXTENSION_CONSTRAINT_INVARIANT_PREDICATE,
          subject: {
            type: parsed.type,
            name: parsed.name,
            identity: candidate.fqn,
          },
          authority: {
            source: "prospective-publish-selection",
            locator: `${candidate.fqn}@${candidate.version}`,
            constraints,
          },
          observation: {
            status: "constraint-mismatch",
            candidateVersion: candidate.version,
            violations,
          },
          expectation: {
            status: "satisfied",
            ranges: constraints
              .map(({ range }) => range)
              .sort((left, right) => left.localeCompare(right)),
          },
        },
      ];
    })
    .sort((left, right) => left.subject.identity.localeCompare(right.subject.identity));
};

/**
 * Combine a desired extension identity and an observed constraint mismatch into a diagnostic
 * fact.
 */
export const makeExtensionConstraintInvariantFact = (
  desired: Pick<DesiredExtensionNode, "type" | "name" | "identity">,
  observation: CanonicalConstraintMismatchObservation,
): ExtensionConstraintInvariantFact => ({
  predicate: EXTENSION_CONSTRAINT_INVARIANT_PREDICATE,
  subject: {
    type: desired.type,
    name: desired.name,
    identity: desiredExtensionKey(desired.identity),
    ...(observation.path === undefined ? {} : { path: observation.path }),
  },
  authority: {
    source: observation.authority.source,
    locator: observation.authority.locator,
    constraints: observation.authority.constraints,
  },
  observation: {
    status: observation.status,
    ...(observation.acceptedVersion === undefined
      ? {}
      : { acceptedVersion: observation.acceptedVersion }),
    ...(observation.observedVersion === undefined
      ? {}
      : { observedVersion: observation.observedVersion }),
  },
  expectation: {
    status: "satisfied",
    // An unconstrained Registry version is judged against the request an
    // absent constraint stands for.
    ranges:
      observation.authority.constraints.length === 0
        ? [normalizeVersionRequest(Option.none())]
        : [...new Set(observation.authority.constraints.map(({ range }) => range))].sort(
            (left, right) => left.localeCompare(right),
          ),
  },
});

/** Stable human and machine-display detail shared by lint and sync. */
export const extensionConstraintFactText = (fact: ExtensionConstraintInvariantFact): string => {
  const constraints = formatConstraintContributors(fact.authority.constraints);
  const versions = [
    fact.observation.acceptedVersion === undefined
      ? undefined
      : `accepted version=${fact.observation.acceptedVersion}`,
    fact.observation.observedVersion === undefined
      ? undefined
      : `observed version=${fact.observation.observedVersion}`,
    fact.observation.candidateVersion === undefined
      ? undefined
      : `candidate version=${fact.observation.candidateVersion}`,
  ].filter((part): part is string => part !== undefined);
  return [
    `fact=${fact.predicate}`,
    `${fact.subject.type} '${fact.subject.identity}' has constraint mismatch`,
    `authority=${fact.authority.source}:${fact.authority.locator}`,
    `constraints=${constraints.length === 0 ? fact.expectation.ranges.join(", ") : constraints}`,
    ...versions,
  ].join("; ");
};

/**
 * The machine-readable reference a refusal carries when an accepted
 * resolution no longer satisfies its effective constraint. Sync and a Pack
 * operation refuse the same fact for the same reason.
 */
export const ACCEPTED_RESOLUTION_INCOMPATIBLE_BLOCKER_ID = "accepted-resolution-incompatible";

/**
 * The one text for an accepted resolution its effective constraint excludes:
 * the constraint fact and the blocking decision. Sync's blocker and a Pack
 * operation's refusal both state it here.
 */
export const acceptedResolutionIncompatibleText = (
  fact: ExtensionConstraintInvariantFact,
): string =>
  `${extensionConstraintFactText(fact)}; decision=blocked; reason=${ACCEPTED_RESOLUTION_INCOMPATIBLE_BLOCKER_ID}`;

/**
 * The one route every refusal of that fact names: explicitly update the
 * affected extension, by its FQN, to accept a resolution its effective
 * constraint admits.
 */
export const acceptedResolutionIncompatibleRecovery = (fqn: string) => ({
  description: "Explicitly update the extension to accept a satisfying resolution.",
  invocation: { command: ["update"], arguments: [recoveryPositional(publicRecoveryValue(fqn))] },
});
