import { Command, CommandSpec, Flag, GlobalFlag, Param } from "effect/cli";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { resolveVerbosityLevel } from "./resolve-verbosity.js";

/** Machine output: schema-backed JSON results, and an absolute prohibition on prompts. */
export const jsonFlag = GlobalFlag.Setting("axm-json")({
  flag: Flag.Boolean("json").pipe(
    Flag.withAlias("j"),
    Param.withDescription("Output machine-readable JSON"),
    Flag.optional,
  ),
});

export const verboseFlag = GlobalFlag.Setting("axm-verbose")({
  flag: Flag.Boolean("verbose").pipe(
    Flag.withAlias("v"),
    Param.withDescription(
      "Show full detail: folded rows, plan and finding details, and redacted error diagnostics",
    ),
    Param.withDefault(false),
  ),
});

export const debugFlag = GlobalFlag.Setting("axm-debug")({
  flag: Flag.Boolean("debug").pipe(
    Param.withDescription("Show redacted cause and stack details; implies --verbose"),
    Param.withDefault(false),
  ),
});

export const quietFlag = GlobalFlag.Setting("axm-quiet")({
  flag: Flag.Boolean("quiet").pipe(
    Flag.withAlias("q"),
    Param.withDescription("Show only final outcomes, errors, and required actions"),
    Param.withDefault(false),
  ),
});

export const offlineFlag = GlobalFlag.Setting("axm-offline")({
  flag: Flag.Boolean("offline").pipe(
    Param.withDescription(
      "Prohibit network access and external commands without network isolation",
    ),
    Param.withDefault(false),
  ),
});

export const plainFlag = Flag.Boolean("plain").pipe(
  Param.withDescription("Write only the secret to stdout; required when stdout is not a terminal"),
  Param.withDefault(false),
);

const versionGlobalFlag = GlobalFlag.Action({
  flag: Flag.Boolean("version").pipe(
    Flag.withDescription("Show version information"),
    Flag.withDefault(false),
  ),
  run: GlobalFlag.Version.run,
});

// AXM reserves -v for verbosity. The same action definitions configure
// Effect CLI and identify requests that cannot coexist with raw credentials.
export const cliBuiltIns = [GlobalFlag.Help, versionGlobalFlag] as const;

/**
 * The process must select the fallback renderer, protect credential stdout
 * and suppress networked tracing before Command.runWith can fail or run a
 * built-in action. Only those decisions belong here. Neither dispatch,
 * interaction nor command mode reads raw arguments.
 *
 * Effect's lexer is internal. Project only startup switches, stopping at --
 * and attaching a cluster's value to its final short option. Differential
 * tests exercise this projection against the registered CLI grammar.
 */
const controls = Option.getOrThrow(
  CommandSpec.resolve(
    Command.make("axm", { plain: plainFlag }).pipe(
      Command.withGlobalFlags([jsonFlag, quietFlag, verboseFlag, debugFlag, offlineFlag]),
    ),
    ["axm"],
    { builtIns: cliBuiltIns },
  ),
).flags;
// Primitive.Boolean documents this vocabulary but keeps its schemas internal.
const isTrue = Schema.is(Schema.Literals(["true", "yes", "on", "1", "y"]));
const isFalse = Schema.is(Schema.Literals(["false", "no", "off", "0", "n"]));

export const startupControls = (args: ReadonlyArray<string>) => {
  const enabled = new Set<string>();
  let action = false;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--") break;
    if (!arg?.startsWith("-")) continue;
    const long = arg.startsWith("--");
    const equals = arg.indexOf("=");
    const name = arg.slice(long ? 2 : 1, equals < 0 ? undefined : equals);
    const names = long ? [name] : Array.from(name);
    for (const [offset, key] of names.entries()) {
      const control = controls.find(
        ({ name, aliases, negation }) =>
          key === name || aliases.includes(key) || (long && negation === key),
      );
      if (control === undefined) continue;
      const flag = control.name;
      const negated = long && key === control.negation;
      // Effect runs a built-in action by presence, even with a false value.
      if (control.scope._tag === "Global" && control.scope.kind === "Action") action = true;
      const last = offset === names.length - 1;
      const value = !last ? undefined : equals < 0 ? args[index + 1] : arg.slice(equals + 1);
      // Invalid and repeated flags remain the parser's responsibility. Only
      // an explicit request reserves stdout on a failed invocation.
      if (negated || isFalse(value) || (last && equals >= 0 && !isTrue(value)))
        enabled.delete(flag);
      else enabled.add(flag);
    }
  }

  const plain = enabled.has("plain");
  const json = enabled.has("json");
  return {
    args,
    format: !plain && json ? "json" : "text",
    offline: enabled.has("offline"),
    verbosity: resolveVerbosityLevel({
      flagQuiet: enabled.has("quiet"),
      flagDebug: enabled.has("debug"),
      flagVerbose: enabled.has("verbose"),
      envVerbose: false,
      envDebug: false,
    }),
    rejection: !plain
      ? undefined
      : json
        ? "--plain and --json are mutually exclusive."
        : action
          ? "--plain cannot be combined with help or version output."
          : undefined,
  } as const;
};
