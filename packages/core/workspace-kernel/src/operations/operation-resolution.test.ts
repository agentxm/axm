import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";

import { StepFailure } from "./errors.js";
import {
  deriveOperationOutcome,
  makeOperationResolution,
  type OperationResolution,
  type ResolvedUnit,
} from "./operation-resolution.js";

const unit = (
  id: string,
  state: ResolvedUnit["state"],
  over?: Partial<ResolvedUnit>,
): ResolvedUnit =>
  ({
    id,
    label: id,
    state,
    ...over,
  }) satisfies ResolvedUnit;

const resolution = (
  over: Partial<Parameters<typeof makeOperationResolution>[0]> & {
    readonly units?: ReadonlyArray<ResolvedUnit>;
  },
): OperationResolution =>
  makeOperationResolution({
    name: "Update skills",
    description: Option.none(),
    mode: "apply",
    atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
    units: [],
    ...over,
  });

describe("deriveOperationOutcome", () => {
  it("an operation-level failure with no terminal units derives failed, not no-op", () => {
    const value = resolution({
      units: [unit("a", "ready")],
      failure: new StepFailure({ category: "internal", detail: "restoration failed" }),
    });
    expect(deriveOperationOutcome(value)).toBe("failed");
  });
});
