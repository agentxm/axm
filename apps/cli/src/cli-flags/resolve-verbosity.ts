import type { VerbosityLevel } from "./verbosity.js";

/** The diagnostic detail a run asks for, across flags and the environment. */
export interface DiagnosticRequest {
  readonly flagQuiet: boolean;
  readonly flagDebug: boolean;
  readonly flagVerbose: boolean;
  readonly envDebug: boolean;
  readonly envVerbose: boolean;
}

/**
 * The detail level a diagnostic request selects: quiet before debug before
 * verbose before ordinary detail, with a flag and its environment request
 * carrying the same weight.
 */
export const resolveVerbosityLevel = (request: DiagnosticRequest): VerbosityLevel =>
  request.flagQuiet
    ? "quiet"
    : request.flagDebug || request.envDebug
      ? "debug"
      : request.flagVerbose || request.envVerbose
        ? "verbose"
        : "normal";
