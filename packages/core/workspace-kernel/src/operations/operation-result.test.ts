import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";

import { StepFailure } from "./errors.js";
import {
  deriveOperationOutcome,
  makeOperationResult,
  type OperationResult,
  type UnitResult,
} from "./operation-result.js";

const unit = (id: string, state: UnitResult["state"], over?: Partial<UnitResult>): UnitResult =>
  ({
    id,
    label: id,
    state,
    ...over,
  }) satisfies UnitResult;

const operationResult = (
  over: Partial<Parameters<typeof makeOperationResult>[0]> & {
    readonly units?: ReadonlyArray<UnitResult>;
  },
): OperationResult =>
  makeOperationResult({
    name: "Update skills",
    description: Option.none(),
    mode: "apply",
    atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
    units: [],
    ...over,
  });

describe("deriveOperationOutcome", () => {
  it("an operation-level failure with no terminal units derives failed, not no-op", () => {
    const value = operationResult({
      units: [unit("a", "ready")],
      failure: new StepFailure({ category: "internal", detail: "restoration failed" }),
    });
    expect(deriveOperationOutcome(value)).toBe("failed");
  });
});
