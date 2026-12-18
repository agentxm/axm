import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";

import {
  makeOperationResult,
  type OperationResult,
  type UnitResult,
} from "@agentxm/workspace-kernel/operations";
import { operationResultExitCode } from "./operation-exit-code.js";

const unit = (id: string, state: UnitResult["state"]): UnitResult => ({
  id,
  label: id,
  state,
});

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

describe("operationExitCode", () => {
  it("C-14: a partial result exits 1", () => {
    expect(
      operationResultExitCode(
        operationResult({ units: [unit("a", "committed"), unit("b", "failed")] }),
      ),
    ).toBe(1);
  });

  it("a flag-requested divergence on a preview exits 1", () => {
    const value = operationResult({
      mode: "preview",
      divergence: true,
      units: [unit("a", "ready")],
    });
    expect(operationResultExitCode(value)).toBe(1);
  });
});
