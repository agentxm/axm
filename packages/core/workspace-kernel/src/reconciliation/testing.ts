/**
 * Support for consumer specifications and tests of reconciliation.
 *
 * The deterministic step-failure conversion carries a failure's own rendering
 * data rather than the kernel's wording, so an example asserts on its
 * producer's sentence and not on the kernel's rendering of it. The install
 * preflight's satisfied observation is exposed so an example can compare it
 * with the settled-install observation. Production source never imports this
 * module.
 *
 * @experimental This API is unstable and may change without notice.
 */
import * as Layer from "effect/Layer";

import {
  OPERATION_ERROR_CATEGORIES,
  StepFailure,
  type ErrorCode,
  OperationRefused,
} from "../operations/index.js";
import { kernelFailureToStepFailure, type KernelFailure } from "./failure-rendering.js";
import { StepFailureConversion } from "./step-failure-conversion.js";

export { observeSatisfiedInstall } from "./extensions/satisfied-install.js";

const isCategory = (value: unknown): value is ErrorCode =>
  typeof value === "string" &&
  OPERATION_ERROR_CATEGORIES.some((category): boolean => category === value);

/** The first sentence a failure or one of its causes carries, else its string form. */
const describeFailure = (failure: unknown): string => {
  if (typeof failure === "object" && failure !== null) {
    for (const key of ["detail", "subject", "message"] as const) {
      if (key in failure) {
        const candidate = Reflect.get(failure, key);
        if (typeof candidate === "string" && candidate.length > 0) return candidate;
      }
    }
    if ("cause" in failure && failure.cause !== undefined && failure.cause !== failure) {
      return describeFailure(failure.cause);
    }
  }
  return String(failure);
};

/**
 * The refusal an operation settles with renders exactly as the kernel renders
 * it, every carried field included; any other failure keeps its own category
 * (or `internal` when it names none) and its own sentence.
 */
const toTestStepFailure = (failure: KernelFailure): StepFailure => {
  if (failure instanceof OperationRefused) return kernelFailureToStepFailure(failure);
  const category: unknown = "category" in failure ? failure.category : undefined;
  return new StepFailure({
    category: isCategory(category) ? category : "internal",
    detail: describeFailure(failure),
    cause: failure,
  });
};

/** The step-failure conversion, bound to the structural rendering above. */
export const StepFailureConversionTest: Layer.Layer<StepFailureConversion> = Layer.succeed(
  StepFailureConversion,
  { toStepFailure: toTestStepFailure },
);
