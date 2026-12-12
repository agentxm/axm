import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";
import type * as Config from "effect/Config";
import { makeAppError, type AppError } from "../../app-error/index.js";
import type { OutputWriteFailed } from "../streams.js";

/** Why a prompt would open, and how to get past it where one may not. */
export interface InteractiveGuard {
  readonly message: string;
  readonly guidance?: string;
  readonly suggestions?: ReadonlyArray<SuggestedAction>;
}

const DEFAULT_GUIDANCE = "Pass the value via a flag or remove --non-interactive.";

/**
 * The failure a guarded prompt raises where it may not open: a usage error
 * naming what was needed and how to supply it without answering a question.
 */
export const promptRequired = (guard: InteractiveGuard): AppError =>
  makeAppError({
    code: "usage",
    detail: `Interactive prompt required: ${guard.message}`,
    suggestions: guard.suggestions ?? [{ description: guard.guidance ?? DEFAULT_GUIDANCE }],
  });

/** The failures `Prompt.run` raises short of a cancellation. */
export type AskFailure = AppError | OutputWriteFailed | Config.ConfigError;

/** The detail each port gives the two failures that carry no wording of their own. */
export interface AskFailureWording {
  /** Interaction configuration could not be read. */
  readonly configuration: string;
  /** The question could not reach the terminal. */
  readonly output: string;
}

/** What a port's own failure carries for a question that did not settle. */
interface AskFailureFields {
  readonly category: "usage" | "internal";
  readonly detail: string;
  readonly suggestions?: NonNullable<AppError["suggestions"]>;
  readonly cause: AskFailure;
}

/**
 * The one translation of a `Prompt.run` failure into a port's failure. A
 * closed prompt carries its own usage detail and recovery; unreadable
 * configuration and a failed write are internal and take the port's wording.
 * A cancellation is never a failure and does not pass through here.
 */
export const askFailureFields = (
  error: AskFailure,
  wording: AskFailureWording,
): AskFailureFields => {
  if (error._tag === "ConfigError") {
    return { category: "internal", detail: wording.configuration, cause: error };
  }
  if (error._tag === "OutputWriteFailed") {
    return { category: "internal", detail: wording.output, cause: error };
  }
  return {
    category: error.code === "usage" ? "usage" : "internal",
    detail: error.detail,
    ...(error.suggestions === undefined ? {} : { suggestions: error.suggestions }),
    cause: error,
  };
};
