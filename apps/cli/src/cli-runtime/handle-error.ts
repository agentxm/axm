import {
  checkDelivery,
  writeNote,
  writeResult,
  cliOutput,
  Output,
  errorEvent,
  suggestionEvent,
  type Lines,
} from "../screen/index.js";
import { collectSensitiveStrings, redactCredentialText } from "@agentxm/host-primitives";
import { OutputWriteFailed } from "../screen/streams.js";
import {
  CLOSED_PIPE_EXIT_CODE,
  isClosedOutputPipe,
  outputFailureToAppError,
} from "./output-failure.js";
import { CliError } from "effect/cli";
import * as Effect from "effect/Effect";
import {
  AppError,
  makeAppError,
  ExitCode,
  exitCodeFor,
  effectiveSuggestionsFor,
  redactSuggestedAction,
} from "../app-error/index.js";
import { appErrorDoc, renderAppError } from "../app-error/view.js";
import { isWorkspaceFailure } from "../app-error/failure-catalog.js";
import { failureToAppError, toAppError } from "../app-error/conversions.js";
import type { OutputFormat } from "./output-mode.js";
import { makeJsonErrorEnvelope, makeJsonErrorEnvelopeFromAppError } from "./json-envelope.js";

const cliErrorMessage = (errors: CliError.ShowHelp["errors"], format: OutputFormat): string =>
  errors
    .map((error) => {
      if (
        format === "text" &&
        error._tag === "UnrecognizedOption" &&
        error.suggestions.length === 1
      ) {
        return `Unrecognized flag: ${error.option}. Did you mean ${error.suggestions[0]}?`;
      }
      return error.message;
    })
    .join("; ");

const cliUsageError = (error: CliError.CliError, format: OutputFormat): AppError =>
  makeAppError({
    code: "usage",
    detail: error._tag === "ShowHelp" ? cliErrorMessage(error.errors, format) : error.message,
    ...(error._tag === "ShowHelp" &&
    error.errors.some((entry) => entry._tag === "UnknownSubcommand")
      ? {
          suggestions: [
            {
              description: "Show supported commands",
              cmd: `${error.commandPath.join(" ")} --help`,
            },
          ],
        }
      : {}),
    cause: error,
  });

/**
 * Classified error result — pure data describing what handleError should do.
 *
 * `stderr` holds the lines to write to stderr in order (human text in text
 * mode; NDJSON event lines in json mode). `stdout` is the final structured
 * document (json mode only). Both are optional — usage/help-only errors emit
 * neither.
 */
export interface ErrorClassification {
  readonly exitCode: number;
  readonly stderr?: ReadonlyArray<string>;
  readonly stderrDoc?: Lines;
  readonly stdout?: string;
}

/**
 * Channel outputs for a handled `AppError` — the single source of truth for how
 * an AppError appears across surfaces, shared by the outer
 * (`classifyError`/`handleError`) and inner (`writeExpectedCliError`) error
 * paths so the two cannot drift:
 * - text: human-readable `renderAppError` (including its single `Next:`
 *   block) on stderr.
 * - json: NDJSON `suggestion` events followed by the `error` event on stderr
 *   (the live stream, mirroring the success renderer), plus the structured
 *   envelope (which also carries the suggestions) on stdout.
 *
 * Suggestions appear once per channel: the stderr stream and the stdout
 * envelope are distinct surfaces, never a doubled block on the same one.
 */
export const renderAppErrorChannels = (
  error: AppError,
  format: OutputFormat,
  options: { readonly verbose: boolean; readonly debug: boolean } = {
    verbose: false,
    debug: false,
  },
): {
  readonly stderr: ReadonlyArray<string>;
  readonly stderrDoc?: Lines;
  readonly stdout?: string;
} => {
  if (format === "text") {
    return {
      stderr: [renderAppError(error, options)],
      stderrDoc: appErrorDoc(error, options),
    };
  }

  const secrets = collectSensitiveStrings(error.metadata);
  return {
    stderr: [
      ...effectiveSuggestionsFor(error).map((suggestion) =>
        JSON.stringify(suggestionEvent(redactSuggestedAction(suggestion, secrets))),
      ),
      JSON.stringify(errorEvent(error.code, redactCredentialText(error.detail, { secrets }))),
    ],
    stdout: JSON.stringify(makeJsonErrorEnvelopeFromAppError(error, options)) + "\n",
  };
};

/**
 * Pure error classification — determines exit code and output without side effects.
 *
 * Channel routing per format:
 * - text:        human-readable to stderr only (no stdout pollution)
 * - json:        typed error JSON to stdout + NDJSON error event to stderr
 * Exit codes:
 * - ShowHelp (no errors) → 0 (help successfully displayed)
 * - ShowHelp (with errors) → 2 (usage — help shown due to invocation error)
 * - CliError → 2 (usage/validation — bad flags, missing args)
 * - Other → 10 (unexpected internal error)
 */
export const classifyError = (
  error: unknown,
  format: OutputFormat,
  options: { readonly verbose: boolean; readonly debug: boolean } = {
    verbose: false,
    debug: false,
  },
): ErrorClassification => {
  if (error instanceof OutputWriteFailed) {
    if (isClosedOutputPipe(error)) return { exitCode: CLOSED_PIPE_EXIT_CODE };
    const channels = renderAppErrorChannels(outputFailureToAppError(error), format, options);
    return {
      exitCode: ExitCode.Internal,
      ...(error.channel === "stdout"
        ? { stderr: channels.stderr, stderrDoc: channels.stderrDoc }
        : {}),
    };
  }
  if (error instanceof AppError) {
    return {
      exitCode: exitCodeFor(error.code),
      ...renderAppErrorChannels(error, format, options),
    };
  }

  if (isWorkspaceFailure(error)) {
    const appError = toAppError(error);
    return {
      exitCode: exitCodeFor(appError.code),
      ...renderAppErrorChannels(appError, format, options),
    };
  }

  if (CliError.isCliError(error)) {
    if (error._tag === "ShowHelp") {
      if (error.errors.length === 0) {
        return { exitCode: ExitCode.Success };
      }

      if (error.errors.some((entry) => entry._tag === "UnknownSubcommand")) {
        return {
          exitCode: ExitCode.Usage,
          ...renderAppErrorChannels(cliUsageError(error, format), format, options),
        };
      }

      if (format !== "text") {
        const message = redactCredentialText(cliErrorMessage(error.errors, format));
        return {
          exitCode: ExitCode.Usage,
          stderr: [JSON.stringify(errorEvent("usage", message))],
          stdout:
            JSON.stringify(
              makeJsonErrorEnvelope({
                code: "usage",
                title: "Usage error",
                detail: message,
              }),
              null,
              2,
            ) + "\n",
        };
      }

      return {
        exitCode: ExitCode.Usage,
        ...renderAppErrorChannels(
          makeAppError({ code: "usage", detail: cliErrorMessage(error.errors, format) }),
          format,
          options,
        ),
      };
    }

    if (format !== "text") {
      const message = redactCredentialText(error.message);
      return {
        exitCode: ExitCode.Usage,
        stderr: [JSON.stringify(errorEvent("usage", message))],
        stdout:
          JSON.stringify(
            makeJsonErrorEnvelope({
              code: "usage",
              title: "Usage error",
              detail: message,
            }),
            null,
            2,
          ) + "\n",
      };
    }

    return { exitCode: ExitCode.Usage };
  }

  const wrapped = failureToAppError(error);
  return {
    exitCode: exitCodeFor(wrapped.code),
    ...renderAppErrorChannels(wrapped, format, options),
  };
};

/**
 * Error routing based on output mode.
 *
 * Classifies the error and acknowledges its output before returning the exit
 * code. The process owner exits only after diagnostic finalizers have drained.
 */
export const handleError = (
  error: unknown,
  format: OutputFormat,
  diagnostic?: {
    readonly diagnosticId?: string;
    readonly diagnostic?: AppError["diagnostic"];
    readonly verbose?: boolean;
    readonly debug?: boolean;
  },
) => {
  const original =
    diagnostic?.diagnosticId === undefined
      ? undefined
      : CliError.isCliError(error)
        ? cliUsageError(error, format)
        : error instanceof OutputWriteFailed
          ? outputFailureToAppError(error)
          : failureToAppError(error);
  const rendered =
    original === undefined
      ? error
      : makeAppError({
          ...original,
          cause: original.cause,
          ...(diagnostic?.diagnosticId === undefined
            ? {}
            : { diagnosticId: diagnostic.diagnosticId }),
          ...(diagnostic?.diagnostic === undefined ? {} : { diagnostic: diagnostic.diagnostic }),
        });
  const classified = classifyError(rendered, format, {
    verbose: diagnostic?.verbose === true,
    debug: diagnostic?.debug === true,
  });
  const { exitCode, stderr, stderrDoc, stdout } =
    error instanceof OutputWriteFailed
      ? isClosedOutputPipe(error)
        ? { exitCode: CLOSED_PIPE_EXIT_CODE }
        : {
            ...classified,
            stdout: undefined,
            ...(error.channel === "stderr" ? { stderr: undefined, stderrDoc: undefined } : {}),
          }
      : classified;
  const output = Effect.gen(function* () {
    const screen = yield* Output;
    if (stderrDoc !== undefined) {
      yield* writeNote(screen, stderrDoc);
    } else {
      for (const line of stderr ?? []) {
        yield* writeNote(screen, line.endsWith("\n") ? line : `${line}\n`);
      }
    }
    if (stdout !== undefined) yield* writeResult(screen, stdout);
    yield* checkDelivery(screen);
  });
  return output.pipe(
    Effect.provide(cliOutput(format === "json")),
    Effect.catchTag("OutputWriteFailed", () => Effect.void),
    Effect.as(exitCode),
  );
};
