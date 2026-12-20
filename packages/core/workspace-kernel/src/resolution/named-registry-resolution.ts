/**
 * One assessment of the recorded Registry index. Ordinary requests use the
 * decision directly. A provider that must verify compatibility against package
 * bytes walks the same candidates in priority order.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Option from "effect/Option";
import type { NamedRegistryCandidate } from "@agentxm/extension-model/unstable/sources/source-host-provider";
import { requiresAxmSkillProbe, type RegistryResolutionPolicyService } from "../sources/index.js";
import {
  isExactVersionRequest,
  normalizeVersionRequest,
} from "@agentxm/extension-model/unstable/version-constraints";
import {
  admittedReleases,
  selectVersion,
} from "@agentxm/extension-model/unstable/version-constraints/version-selection";
import {
  isVersionEntryEligibleAt,
  releaseAgeEvidence,
  releaseAgeExceptionForIdentity,
} from "./release-age-policy.js";

/**
 * Constraints and withdrawal status determine which releases the request can
 * name. Age orders those candidates into selectable and held sets. An accepted
 * release from the same publisher can remain selected while it ages, but only
 * if the request still admits it. It cannot simultaneously be a holdback.
 */
export const assessNamedRegistryVersions: RegistryResolutionPolicyService["assess"] = (
  index,
  options,
) => {
  const request = normalizeVersionRequest(options.versionRange);
  const matching = admittedReleases(index.versions, options.versionRange);
  const newest = matching[0];
  if (newest === undefined)
    return {
      decision: isExactVersionRequest(request)
        ? { kind: "not_found" }
        : { kind: "version_unsatisfied", requestedRange: request },
    };

  const evaluation = options.releaseAgeEvaluation;
  const exception = releaseAgeExceptionForIdentity(evaluation, index);
  const accepted =
    options.accepted?.publisherBindingId === index.publisherBindingId
      ? options.accepted.version
      : undefined;
  const probe = requiresAxmSkillProbe(options);
  const selectable: NamedRegistryCandidate[] = [];
  const held: NamedRegistryCandidate[] = [];
  for (const entry of matching) {
    const { version } = entry;
    if (isVersionEntryEligibleAt(entry, evaluation)) {
      selectable.push({ version, outcome: { kind: "selected" } });
    } else if (exception !== undefined) {
      selectable.push({
        version,
        outcome: { kind: "excepted", bypassed: releaseAgeEvidence(entry, evaluation), exception },
      });
    } else if (version === accepted) {
      selectable.push({ version, outcome: { kind: "selected" } });
    } else if (probe || entry === newest) {
      held.push({
        version,
        outcome: { kind: "held", candidate: releaseAgeEvidence(entry, evaluation) },
      });
    }
    // Only a compatibility probe can disqualify the highest selectable release.
    if (!probe && selectable.length > 0) break;
  }
  const selected = selectable[0];
  const firstHeld = held[0]?.outcome;
  const newerHeld =
    firstHeld?.kind === "held" && firstHeld.candidate.version === newest.version
      ? firstHeld.candidate
      : undefined;
  if (selected === undefined)
    return {
      decision: {
        kind: "policy_held",
        ...(Option.isSome(options.versionRange) ? { requestedRange: request } : {}),
        candidate: newerHeld ?? releaseAgeEvidence(newest, evaluation),
      },
    };

  const newestVisible =
    request === "*"
      ? newest.version
      : Option.getOrUndefined(selectVersion(index.versions))?.version;
  const visible = newestVisible === undefined ? {} : { newestVisible };
  return {
    decision:
      selected.outcome.kind === "excepted"
        ? { ...selected.outcome, version: selected.version, ...visible }
        : {
            kind: "selected",
            version: selected.version,
            ...(newerHeld === undefined ? {} : { newerHeld }),
            ...visible,
          },
    ...(probe ? { probeCandidates: [...selectable, ...held] } : {}),
  };
};
