/**
 * The one rendering of a desired node's canonical observation.
 *
 * Lint findings and sync blockers state the same fact about a desired node,
 * so both render it here rather than each describing the observation.
 *
 * @experimental This API is unstable and may change without notice.
 */

import {
  desiredExtensionKey,
  type CanonicalObservation,
  type DesiredExtensionNode,
} from "../workspace-state/index.js";
import {
  extensionConstraintFactText,
  makeExtensionConstraintInvariantFact,
} from "./constraint-invariant-fact.js";

/** Stable text for one desired node's canonical observation, shared by lint and sync. */
export const canonicalObservationFactText = (
  desired: DesiredExtensionNode,
  observation: CanonicalObservation,
): string => {
  const subject = `${desired.type} '${desiredExtensionKey(desired.identity)}'`;
  switch (observation.status) {
    case "constraint-mismatch":
      return extensionConstraintFactText(
        makeExtensionConstraintInvariantFact(desired, observation),
      );
    case "missing-resolution":
      return `${subject} has no matching lockfile entry`;
    case "materialization-mismatch":
      return `${subject} failed the file integrity check against the lockfile`;
    case "missing":
      return `${subject} is missing`;
    case "wrong-origin":
      return `${subject} does not match the configured extension or source`;
    case "corrupt":
      return `${subject} is unreadable or invalid`;
    case "incomplete":
      return `${subject} has missing or unreadable files`;
    case "usable":
      return `${subject} is usable`;
    case "not-applicable":
      return `${subject} does not require a package check`;
  }
};
