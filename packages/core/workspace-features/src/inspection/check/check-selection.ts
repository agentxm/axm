import * as Data from "effect/Data";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import type { LocalInspectionRequest } from "../show/local-inspection-selection.js";

export const DEFAULT_CHECKS = [
  "compatibility",
  "ownership",
  "lint",
  "convergence",
] as const;
export const CheckKindSchema = Schema.Literals(DEFAULT_CHECKS);
export type CheckKind = typeof CheckKindSchema.Type;

const isCheckKind = Schema.is(CheckKindSchema);

export interface LocalCheckRequest extends LocalInspectionRequest {
  readonly checks: ReadonlyArray<CheckKind>;
  readonly strict: boolean;
}

class InvalidCheckSelection extends Data.TaggedError("InvalidCheckSelection")<{
  readonly detail: string;
}> {}

/**
 * Parse a comma-separated list in request order, sharing duplicate checks.
 * An omitted selection requests every check. Empty or unknown entries fail
 * with `InvalidCheckSelection` before any workspace observation.
 *
 * @example
 * ```ts
 * import { parseCheckSelection } from "@agentxm/workspace-features/inspection"
 * const selection = parseCheckSelection("ownership, lint, ownership")
 * ```
 */
export const parseCheckSelection = (
  input: string | undefined,
): Result.Result<ReadonlyArray<CheckKind>, InvalidCheckSelection> => {
  if (input === undefined) return Result.succeed(DEFAULT_CHECKS);
  const selected = new Set<CheckKind>();
  for (const raw of input.split(",")) {
    const value = raw.trim();
    if (!isCheckKind(value)) {
      return Result.fail(
        new InvalidCheckSelection({
          detail:
            value.length === 0
              ? "Select a nonempty set of checks"
              : `Unknown check: ${value}. Choose ${DEFAULT_CHECKS.join(", ")}`,
        }),
      );
    }
    selected.add(value);
  }
  return Result.succeed([...selected]);
};
