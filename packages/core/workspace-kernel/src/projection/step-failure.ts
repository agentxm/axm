/**
 * The rendering of the shared-projection failure family into the one
 * rendered failure a plan step settles with and the application boundary
 * projects.
 *
 * The projection slice owns the rendering of its own family, so every layer
 * above it renders a projection failure the same way.
 *
 * @experimental This API is unstable and may change without notice.
 */

import {
  defineFailureFamily,
  makeStepFailure,
  renderCarriedFailure,
  type StepFailure,
} from "../operations/index.js";
import {
  AuthoredContributorUnsupported,
  ContributorIdentityInvalid,
  ContributorTreeMismatch,
  ContributorUnresolved,
  DesiredStateIncomplete,
  ManagedRegionViolation,
  ProjectionIoFailed,
  ProjectionTargetUnsupported,
  type ProjectionError,
} from "./errors.js";
import { InstructionMaintenanceFailed } from "./instructions/errors.js";

/** Every shared-projection failure, including instruction maintenance. */
type ProjectionFamilyFailure = ProjectionError | InstructionMaintenanceFailed;

/** Translate one shared-projection failure. */
export const projectionErrorToStepFailure = (error: ProjectionFamilyFailure): StepFailure => {
  switch (error._tag) {
    case "DesiredStateIncomplete":
      return makeStepFailure({
        category: "conflict",
        detail: `AXM could not establish a complete contributor set for the proposed output: ${error.problems}`,
        suggestions: [
          {
            description:
              "Inspect the named Pack or configuration with axm show. Correct its source, manifest or constraint, then preview the targeted update before retrying the workspace update.",
          },
        ],
      });
    case "AuthoredContributorUnsupported":
      return makeStepFailure({
        category: "validation",
        detail: `User workspaces do not support workspace-authored ${error.type} extensions`,
      });
    case "ContributorIdentityInvalid":
      return makeStepFailure({
        category: "validation",
        detail: `Invalid workspace ${error.type} identity: ${error.identity}`,
      });
    case "ContributorUnresolved":
      return makeStepFailure({
        category: "conflict",
        detail: `AXM has no locked version for active ${error.type} ${error.name}`,
      });
    case "ContributorTreeMismatch":
      return makeStepFailure({
        category: "conflict",
        detail: `Installed package files differ from axm.lock: ${error.packageRoot}`,
        suggestions: [
          {
            description:
              "Restore the accepted package with install or update, or fork it into the authored workspace tree before editing.",
          },
        ],
      });
    case "ProjectionTargetUnsupported":
      return makeStepFailure({ category: "validation", detail: error.detail });
    case "ManagedRegionViolation":
      return makeStepFailure({
        category: "conflict",
        detail: `AXM cannot safely update its section in ${error.displayPath}${error.reason === undefined ? "" : `: ${error.reason}`}`,
      });
    case "ProjectionIoFailed":
      return makeStepFailure({
        category: "internal",
        detail:
          error.step === "inspect"
            ? `Failed to inspect AXM's section in ${error.path}`
            : error.step === "read"
              ? `Failed to read AXM's section in ${error.path}`
              : `Failed to update AXM's section in ${error.path}`,
        cause: error.cause,
      });
    case "InstructionMaintenanceFailed":
      return renderCarriedFailure(error);
  }
};

/** The shared-projection failure family. */
export const projectionFailures = defineFailureFamily({
  classes: () =>
    [
      DesiredStateIncomplete,
      AuthoredContributorUnsupported,
      ContributorIdentityInvalid,
      ContributorUnresolved,
      ContributorTreeMismatch,
      ProjectionTargetUnsupported,
      ManagedRegionViolation,
      ProjectionIoFailed,
      InstructionMaintenanceFailed,
    ] as const,
  render: projectionErrorToStepFailure,
});
