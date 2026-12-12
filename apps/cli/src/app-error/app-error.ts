import {
  type CommandInvocation,
  type FailureDiagnostic,
  defaultFailureDetail,
  type FailureAction,
  type FailureInput,
  type FailureMetadata,
  type FailureProblem,
  type FailureSuggestedAction,
  OPERATION_ERROR_CATEGORIES,
  type ErrorCode,
} from "@agentxm/workspace-kernel/operations";

import * as Data from "effect/Data";

import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";

/**
 * Named exit codes for the CLI. `Success` is the only exit code without an
 * `ErrorCode` counterpart; the rest map 1:1 with `ErrorCode` via
 * `exitCodeFor`.
 *
 * Reserved ranges:
 * - `0` — success
 * - `1`–`16` — AXM application errors (this enum)
 * - `17`–`127` — reserved for future AXM application errors; do not reuse
 * - `128`+ — POSIX signal convention (130 SIGINT, 141 SIGPIPE, 143 SIGTERM); set by the
 *   runtime's signal handlers and the operation exit mapping, not by
 *   `AppError`
 *
 * The numeric values diverge from `sysexits.h` deliberately: AXM uses a
 * flat 1–N scheme so the `code` field in JSON output stays the agent-facing
 * discriminator rather than the number.
 *
 * `ExitCodeDefinitions` below holds the one public meaning of every code,
 * including the signal codes; the help topic at
 * `apps/cli/help/topics/exit-codes.md` is pinned to it by
 * `cli/exit-codes-match-published-reference`. Each member here names only the
 * `ErrorCode` it pairs with.
 */
export const ExitCode = {
  /** Pairs with no `ErrorCode`. */
  Success: 0,
  /** Pairs with `ErrorCode` `issues`. */
  Issues: 1,
  /** Pairs with `ErrorCode` `usage`. */
  Usage: 2,
  /** Pairs with `ErrorCode` `not_found`. */
  NotFound: 3,
  /** Pairs with `ErrorCode` `auth`. */
  Auth: 4,
  /** Pairs with `ErrorCode` `forbidden`. */
  Forbidden: 5,
  /** Pairs with `ErrorCode` `conflict`. */
  Conflict: 6,
  /** Pairs with `ErrorCode` `rate_limit`. */
  RateLimit: 7,
  /** Pairs with `ErrorCode` `network`. */
  Network: 8,
  /** Pairs with `ErrorCode` `validation`. */
  Validation: 9,
  /** Pairs with `ErrorCode` `internal`. */
  Internal: 10,
  /** Pairs with `ErrorCode` `unavailable`. */
  Unavailable: 11,
  /** Pairs with `ErrorCode` `quota`. */
  Quota: 12,
  /** Pairs with `ErrorCode` `auth_required`. */
  AuthRequired: 13,
  /** Pairs with `ErrorCode` `auth_expired`. */
  AuthExpired: 14,
  /** Pairs with `ErrorCode` `auth_denied`. */
  AuthDenied: 15,
  /** Pairs with `ErrorCode` `timeout`. */
  Timeout: 16,
} as const;

export type ExitCode = (typeof ExitCode)[keyof typeof ExitCode];

/** POSIX signal exits are separate from application errors. */
export const SignalExitCode = { SIGINT: 130, SIGPIPE: 141, SIGTERM: 143 } as const;

/** Canonical public meaning of every AXM process exit code. */
export const ExitCodeDefinitions = [
  {
    code: ExitCode.Success,
    meaning: "Success. Also used for help output and cancelled prompts.",
  },
  {
    code: ExitCode.Issues,
    meaning:
      'Ran, but reported problems requiring attention: lint findings, a preview whose --fail-on-change found divergence, or a partial outcome. Any "ran but found problems" outcome belongs here.',
  },
  {
    code: ExitCode.Usage,
    meaning:
      "Invalid invocation, approval-required, or override-required. Fix the invocation or use the reported recovery action.",
  },
  { code: ExitCode.NotFound, meaning: "Resource doesn't exist or isn't visible." },
  {
    code: ExitCode.Auth,
    meaning: "Credentials were rejected, are invalid, or expired. Sign in again.",
  },
  {
    code: ExitCode.Forbidden,
    meaning: "Signed in, but not authorized for this action.",
  },
  {
    code: ExitCode.Conflict,
    meaning:
      "Conflicts with current state: stale-candidate, resource-conflict, policy-excluded, or dependency-cycle (including existing resources, version mismatches, and concurrent updates). Reconcile and retry.",
  },
  { code: ExitCode.RateLimit, meaning: "Rate limited. Retry after a backoff." },
  {
    code: ExitCode.Network,
    meaning: "Couldn't reach the remote service (DNS, TCP, TLS). Usually retryable.",
  },
  {
    code: ExitCode.Validation,
    meaning: "Input parsed but failed validation. Correct it and retry.",
  },
  {
    code: ExitCode.Internal,
    meaning: "Unexpected internal error. This is likely a bug, so please report it.",
  },
  {
    code: ExitCode.Unavailable,
    meaning: "Service is responsive but temporarily unable to serve.",
  },
  {
    code: ExitCode.Quota,
    meaning: "Quota, storage, or plan limit exhausted.",
  },
  {
    code: ExitCode.AuthRequired,
    meaning:
      "Authentication or authorization is waiting on a person to complete a required action.",
  },
  {
    code: ExitCode.AuthExpired,
    meaning: "A pending authentication flow expired.",
  },
  {
    code: ExitCode.AuthDenied,
    meaning: "A person denied or cancelled a pending authentication flow.",
  },
  {
    code: ExitCode.Timeout,
    meaning:
      "A bounded operation did not complete before its deadline, including a caller-selected wait.",
  },
  {
    code: SignalExitCode.SIGINT,
    meaning:
      "Interrupted by SIGINT. Unsettled local work follows its rollback contract; committed effects remain reported.",
  },
  {
    code: SignalExitCode.SIGPIPE,
    meaning: "Output consumer closed the pipe. Output delivery was cancelled.",
  },
  {
    code: SignalExitCode.SIGTERM,
    meaning:
      "Terminated by SIGTERM. Unsettled local work follows its rollback contract; committed effects remain reported.",
  },
] as const;

export type AppErrorClass = "internal" | "user" | "external";

const ExitCodeByAppErrorCode: Readonly<Record<ErrorCode, ExitCode>> = {
  issues: ExitCode.Issues,
  usage: ExitCode.Usage,
  not_found: ExitCode.NotFound,
  auth: ExitCode.Auth,
  forbidden: ExitCode.Forbidden,
  conflict: ExitCode.Conflict,
  rate_limit: ExitCode.RateLimit,
  network: ExitCode.Network,
  validation: ExitCode.Validation,
  internal: ExitCode.Internal,
  unavailable: ExitCode.Unavailable,
  quota: ExitCode.Quota,
  auth_required: ExitCode.AuthRequired,
  auth_expired: ExitCode.AuthExpired,
  auth_denied: ExitCode.AuthDenied,
  timeout: ExitCode.Timeout,
};

export const exitCodeFor = (code: ErrorCode): ExitCode => ExitCodeByAppErrorCode[code];

/**
 * The `ErrorCode` a non-zero application exit code pairs with, read from
 * the same 1:1 table; `undefined` for success and the signal codes.
 */
export const appErrorCodeForExit = (exitCode: number): ErrorCode | undefined =>
  OPERATION_ERROR_CATEGORIES.find((code) => ExitCodeByAppErrorCode[code] === exitCode);

/** The pending action a failure hands to a person, as the kernel renders it. */
export type AppErrorAction = FailureAction;

const DefaultTitleByAppErrorCode: Readonly<Record<ErrorCode, string>> = {
  auth: "Unauthorized",
  forbidden: "Forbidden",
  not_found: "Not found",
  conflict: "Conflict",
  rate_limit: "Too many requests",
  validation: "Invalid request",
  network: "Network error",
  unavailable: "Service unavailable",
  quota: "Quota exceeded",
  internal: "Internal error",
  usage: "Usage error",
  issues: "Issues found",
  auth_required: "Authentication required",
  auth_expired: "Authentication expired",
  auth_denied: "Authentication denied",
  timeout: "Timed out",
};

export const defaultTitleFor = (code: ErrorCode): string => DefaultTitleByAppErrorCode[code];

/**
 * Baseline suggested next actions per error category, used when a caller
 * attaches no error-specific suggestions of its own. Codes without a sensible
 * generic follow-up map to an empty list.
 */
const DefaultSuggestionsByAppErrorCode: Readonly<
  Record<ErrorCode, ReadonlyArray<SuggestedAction>>
> = {
  internal: [
    {
      description: "Report this bug, with the diagnostic ID if one is shown",
      url: "https://github.com/agentxm/axm/issues/new/choose",
    },
  ],
  network: [{ description: "Check your network connection and the registry URL, then retry" }],
  unavailable: [{ description: "Retry in a few moments; the service is temporarily unavailable" }],
  auth: [],
  forbidden: [],
  not_found: [],
  conflict: [],
  rate_limit: [],
  validation: [],
  usage: [],
  issues: [],
  quota: [],
  auth_required: [],
  auth_expired: [],
  auth_denied: [],
  timeout: [],
};

/** Baseline suggested next actions for an error category. */
const defaultSuggestionsFor = (code: ErrorCode): ReadonlyArray<SuggestedAction> =>
  DefaultSuggestionsByAppErrorCode[code];

const AppErrorClassByAppErrorCode: Readonly<Record<ErrorCode, AppErrorClass>> = {
  internal: "internal",
  network: "external",
  unavailable: "external",
  rate_limit: "external",
  quota: "external",
  auth: "user",
  forbidden: "user",
  not_found: "user",
  conflict: "user",
  validation: "user",
  usage: "user",
  issues: "user",
  auth_required: "user",
  auth_expired: "user",
  auth_denied: "user",
  timeout: "external",
};

export const errorClassForAppErrorCode = (code: ErrorCode): AppErrorClass =>
  AppErrorClassByAppErrorCode[code];

/**
 * Resolve the suggestions to surface for an error: the caller's own
 * suggestions when present, otherwise the baseline set for the error code.
 * Used by both human (`renderAppError`) and JSON (`makeJsonErrorEnvelope`)
 * output so the two surfaces stay consistent.
 */
export const effectiveSuggestionsFor = (error: AppError): ReadonlyArray<FailureSuggestedAction> =>
  error.suggestions !== undefined && error.suggestions.length > 0
    ? error.suggestions
    : defaultSuggestionsFor(error.code);

export class AppError extends Data.TaggedError("AppError")<{
  readonly code: ErrorCode;
  readonly diagnostic?: FailureDiagnostic;
  readonly diagnosticId?: string;
  readonly title: string;
  readonly detail: string;
  readonly metadata?: FailureMetadata;
  readonly status?: "pending-human";
  readonly retryable?: boolean;
  readonly blockedOn?: "human";
  readonly action?: AppErrorAction;
  readonly problem?: FailureProblem;
  readonly inputs?: ReadonlyArray<FailureInput>;
  readonly suggestions?: ReadonlyArray<FailureSuggestedAction>;
  readonly cause: unknown;
}> {}

export const makeAppError = (args: {
  readonly code: ErrorCode;
  readonly diagnostic?: FailureDiagnostic;
  readonly diagnosticId?: string;
  readonly title?: string;
  readonly detail?: string;
  readonly metadata?: FailureMetadata;
  readonly status?: "pending-human";
  readonly retryable?: boolean;
  readonly blockedOn?: "human";
  readonly action?: AppErrorAction;
  readonly problem?: FailureProblem;
  readonly inputs?: ReadonlyArray<FailureInput>;
  readonly recover?: string;
  readonly cmd?: string;
  readonly invocation?: CommandInvocation;
  readonly suggestions?: ReadonlyArray<FailureSuggestedAction>;
  readonly cause?: unknown;
}): AppError => {
  const recover =
    args.recover === undefined
      ? []
      : [
          {
            description: args.recover,
            ...(args.cmd !== undefined ? { cmd: args.cmd } : {}),
            ...(args.invocation === undefined ? {} : { invocation: args.invocation }),
          },
        ];
  const suggestions = [...recover, ...(args.suggestions ?? [])];

  return new AppError({
    code: args.code,
    ...(args.diagnostic === undefined ? {} : { diagnostic: args.diagnostic }),
    ...(args.diagnosticId === undefined ? {} : { diagnosticId: args.diagnosticId }),
    title: args.title ?? defaultTitleFor(args.code),
    detail: args.detail ?? defaultFailureDetail(args.code),
    ...(args.metadata !== undefined ? { metadata: args.metadata } : {}),
    ...(args.status !== undefined ? { status: args.status } : {}),
    ...(args.retryable !== undefined ? { retryable: args.retryable } : {}),
    ...(args.blockedOn !== undefined ? { blockedOn: args.blockedOn } : {}),
    ...(args.action !== undefined ? { action: args.action } : {}),
    ...(args.problem !== undefined ? { problem: args.problem } : {}),
    ...(args.inputs !== undefined && args.inputs.length > 0 ? { inputs: args.inputs } : {}),
    ...(suggestions.length > 0 ? { suggestions } : {}),
    cause: args.cause,
  });
};
