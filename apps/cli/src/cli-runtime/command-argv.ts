import { HelpParameters, commandSpec } from "../cli-parameters.js";
import * as ServiceMap from "effect/Context";
import { Command, Param } from "effect/cli";

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export interface CommandArgvService {
  /** The command's parsed input, as its handler received it. */
  readonly value: unknown;
  readonly paramKinds: Readonly<Record<string, "argument" | "flag">>;
}

export class CommandArgv extends ServiceMap.Service<CommandArgv, CommandArgvService>()(
  "axm.sh/cli-runtime/command-argv/CommandArgv",
) {}

// ---------------------------------------------------------------------------
// Config introspection
// ---------------------------------------------------------------------------

const extractParamKinds = (
  config: Readonly<Record<string, unknown>>,
): Record<string, "argument" | "flag"> => {
  const result: Record<string, "argument" | "flag"> = {};
  for (const [key, value] of Object.entries(config)) {
    if (Param.isParam(value)) {
      result[key] = value.kind;
    }
  }
  return result;
};

// ---------------------------------------------------------------------------
// Tracking middleware
// ---------------------------------------------------------------------------

export const withArgvTracking =
  (config: Readonly<Record<string, unknown>>) =>
  <const Name extends string, Input, ContextInput, E, R>(
    self: Command.Command<Name, Input, ContextInput, E, R>,
  ) =>
    Command.provideSync(CommandArgv, (input: Input) => ({
      value: input,
      paramKinds: extractParamKinds(config),
    }))(self).pipe(Command.annotate(HelpParameters, () => commandSpec(self)));

// ---------------------------------------------------------------------------
// Serialization
// ---------------------------------------------------------------------------

export const serializeArgv = (
  argv: unknown,
  paramKinds: Readonly<Record<string, "argument" | "flag">>,
): Record<string, string> => {
  const result: Record<string, string> = {};
  if (typeof argv !== "object" || argv === null) return result;
  const entries: ReadonlyArray<readonly [string, unknown]> = Object.entries(argv);
  for (const [key, value] of entries) {
    if (value == null) continue;
    const prefix = paramKinds[key] === "argument" ? "cli.arg" : "cli.flag";
    // Record that the argument/flag was provided, but never its value: a
    // user-supplied value can carry secrets (MCP `Authorization` headers,
    // `--env` values, tokens embedded in install URLs) that must not leave the
    // machine via telemetry. Boolean toggles carry no secret, so keep them.
    result[`${prefix}.${key}`] = typeof value === "boolean" ? String(value) : "<redacted>";
  }
  return result;
};
