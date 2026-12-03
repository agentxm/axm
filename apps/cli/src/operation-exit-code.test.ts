import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";

import {
  makeOperationResolution,
  type OperationResolution,
  type ResolvedUnit,
} from "@agentxm/workspace-kernel/operations";
import { resolutionExitCode } from "./operation-exit-code.js";

const unit = (id: string, state: ResolvedUnit["state"]): ResolvedUnit => ({
  id,
  label: id,
  state,
});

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

describe("operationExitCode", () => {
  it("C-14: a partial resolution exits 1", () => {
    expect(
      resolutionExitCode(resolution({ units: [unit("a", "committed"), unit("b", "failed")] })),
    ).toBe(1);
  });

  it("a flag-requested divergence on a preview exits 1", () => {
    const value = resolution({ mode: "preview", divergence: true, units: [unit("a", "ready")] });
    expect(resolutionExitCode(value)).toBe(1);
  });
});
