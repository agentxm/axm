import * as Schema from "effect/Schema";
import { proposesChange } from "./artifact-change.js";
import { deriveOperationOutcome, type OperationResult } from "./operation-result.js";

export const ReleaseAgeAdmissionSchema = Schema.Literals(["admitted", "proposed", "evaluated"]);

/**
 * An exception proves eligibility only. An admission requires a surviving
 * commit for the selected release, or a ready proposal under review.
 * The private source and unit identities stay inside the candidate.
 */
export const releaseAgeAdmissions = (
  operationResult: OperationResult<unknown>,
  phase: "confirmation" | "result" = "result",
) => {
  const decisions = operationResult.releaseAge?.bypasses ?? [];
  if (decisions.length === 0) return [];
  const reviewing =
    phase === "confirmation" ||
    (operationResult.mode === "preview" && deriveOperationOutcome(operationResult) === "previewed");
  const admitting = new Set(
    operationResult.units
      .filter((unit) =>
        reviewing
          ? // A package proposal is conclusive even when other effects of its
            // enclosing unit are unknown. No unit is inferred from a label.
            unit.state === "ready" && (unit.proposal === "unknown" || proposesChange(unit.proposal))
          : operationResult.mode === "apply" && unit.state === "committed",
      )
      .map((unit) => unit.id),
  );
  return decisions.map(({ packageKey: _packageKey, proposedBy, ...decision }) => {
    const admission: typeof ReleaseAgeAdmissionSchema.Type = proposedBy.some((id) =>
      admitting.has(id),
    )
      ? reviewing
        ? "proposed"
        : "admitted"
      : "evaluated";
    return { ...decision, admission };
  });
};
