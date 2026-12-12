import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { Param, Flag, GlobalFlag } from "effect/cli";

// ---------------------------------------------------------------------------
// Global flag definitions (parsed by Effect CLI at the root command level)
// ---------------------------------------------------------------------------

export { nonInteractiveFlag } from "./non-interactive.js";
import { nonInteractiveFlag } from "./non-interactive.js";

export { jsonFlag } from "./json-flag.js";
import { jsonFlag } from "./json-flag.js";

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

export const directoryFlag = GlobalFlag.Setting("axm-directory")({
  flag: Flag.Directory("directory", { mustExist: true }).pipe(
    Flag.withAlias("C"),
    Param.withDescription(
      "Run as if AXM was started in this directory (relative paths resolve from there)",
    ),
    Flag.optional,
  ),
});

export { resolveVerbosityFromArgv, resolveVerbosityLevel } from "./resolve-verbosity.js";
export { isAgentSession, promptAvailability } from "./interactivity.js";

// ---------------------------------------------------------------------------
// Verbosity
// ---------------------------------------------------------------------------

export {
  Verbosity,
  type VerbosityLevel,
  makeVerbosityLayer,
  verbosityToLogLevel,
} from "./verbosity.js";

// ---------------------------------------------------------------------------
// Per-command flag definitions — import and include in Command.make() flags
// for commands that need them. Not global — they only appear in --help for
// commands that declare them.
// ---------------------------------------------------------------------------

/**
 * Preapproval of one documented confirmation. Only a command whose
 * capabilities declare a preapprovable confirmation registers this flag, and
 * it registers it with a description naming that confirmation; see
 * `root/shared/command-capabilities.ts`.
 */
export const yesFlag = Flag.Boolean("yes").pipe(
  Flag.withAlias("y"),
  Param.withDescription("Approve the documented confirmation in advance"),
  Param.withDefault(false),
);

/**
 * Every override flag the CLI exposes, declared with the one policy it
 * bypasses. This object is the definition site: an override flag is built
 * from a row here, so a new one cannot enter the surface without naming its
 * policy, and the conformance specification reads these rows rather than a
 * hand-copied table. `policy` is the lowercase phrase every rendered help
 * description for that flag must contain.
 */
const OVERRIDE_FLAG_DECLARATIONS = {
  reinstall: {
    policy: "reinstall",
    description: "Reinstall the accepted resolution without overwriting local changes",
  },

  "accept-warnings": {
    policy: "warning",
    description: "Apply the plan even when preflight reports unresolved warnings",
  },
  "accept-execution-changes": {
    policy: "execution changes",
    description: "Accept external Hook/MCP execution changes for this invocation only",
  },
  "ignore-release-age": {
    policy: "release age",
    description:
      "Take a release younger than the configured minimum release age, for this run only",
  },
  "replace-unrecorded": {
    policy: "unrecorded output",
    description:
      "Overwrite files at planned paths that AXM has no record of writing (unrecorded output)",
  },
  "discard-modified": {
    policy: "modified output",
    description: "Delete projected files even when modified since AXM wrote them (modified output)",
  },
} as const satisfies Record<string, { readonly policy: string; readonly description: string }>;

type OverrideFlagName = keyof typeof OVERRIDE_FLAG_DECLARATIONS;

/** Rendered flag spelling mapped to the policy phrase its help must name. */
export const NAMED_OVERRIDE_POLICIES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(OVERRIDE_FLAG_DECLARATIONS).map(([name, declaration]) => [
    `--${name}`,
    declaration.policy,
  ]),
);

const makeOverrideFlag = (name: OverrideFlagName) =>
  Flag.Boolean(name).pipe(
    Param.withDescription(OVERRIDE_FLAG_DECLARATIONS[name].description),
    Param.withDefault(false),
  );

export const reinstallFlag = makeOverrideFlag("reinstall");

/**
 * The one-shot minimum-release-age override. Every command whose outcome the
 * gate can change registers this exact definition, so the flag carries one
 * meaning across the surface and no other flag grants the bypass.
 */
export const ignoreReleaseAgeFlag = makeOverrideFlag("ignore-release-age");

export const acceptWarningsFlag = makeOverrideFlag("accept-warnings");

export const acceptExecutionChangesFlag = GlobalFlag.Setting("axm-accept-execution-changes")({
  flag: makeOverrideFlag("accept-execution-changes"),
});

/**
 * The whole-file projection overrides. A command that can write a projected
 * file registers `--replace-unrecorded`; one that can delete a projected file
 * registers `--discard-modified`. Each command hands its parsed values to
 * `withProjectionOutputPosture` at its boundary.
 */
export const replaceUnrecordedFlag = makeOverrideFlag("replace-unrecorded");

export const discardModifiedFlag = makeOverrideFlag("discard-modified");

/**
 * The one assessment flag. A command that can assess its intended change
 * without applying it registers exactly this flag; no command spells the
 * assessment any other way.
 */
export const previewFlag = Flag.Boolean("preview").pipe(
  Param.withDescription("Show what would change without applying it"),
  Param.withDefault(false),
);

export { agentFlag } from "./agent-flag.js";

// ---------------------------------------------------------------------------
// Test helper
// ---------------------------------------------------------------------------

import { makeVerbosityLayer, type VerbosityLevel } from "./verbosity.js";

/** Command-line switches shared by test contexts. Omission preserves the fixture default. */
export interface TestFlagOverrides {
  readonly verbose?: boolean | undefined;
  readonly debug?: boolean | undefined;
  readonly quiet?: boolean | undefined;
  readonly nonInteractive?: boolean | undefined;
  readonly json?: boolean | undefined;
}

/** Provide command flags for tests, defaulting to non-interactive execution. */
export const TestFlagsLayer = (overrides?: TestFlagOverrides) => {
  const level: VerbosityLevel = overrides?.quiet
    ? "quiet"
    : overrides?.debug
      ? "debug"
      : overrides?.verbose
        ? "verbose"
        : "normal";
  return Layer.mergeAll(
    makeVerbosityLayer(level),
    Layer.succeed(
      nonInteractiveFlag,
      overrides?.nonInteractive === undefined
        ? Option.some(true)
        : Option.some(overrides.nonInteractive),
    ),
    Layer.succeed(
      jsonFlag,
      overrides?.json === undefined ? Option.none() : Option.some(overrides.json),
    ),
    Layer.succeed(quietFlag, overrides?.quiet ?? false),
    Layer.succeed(verboseFlag, overrides?.verbose ?? false),
    Layer.succeed(debugFlag, overrides?.debug ?? false),
  );
};

/** Listing and search summary for every authored extension type. */
export const descriptionFlag = Flag.String("description").pipe(
  Param.withDescription("Short registry-facing summary shown in listings and search results"),
  Flag.optional,
);

/** One Registry selector, resolved before transport and credentials are composed. */
export const registryFlag = Flag.String("registry").pipe(
  Param.withDescription("Registry name or absolute URL; defaults to axm.json defaultRegistry"),
  Flag.optional,
);

export const axmGlobalFlags = [
  offlineFlag,
  acceptExecutionChangesFlag,
  nonInteractiveFlag,
  verboseFlag,
  debugFlag,
  quietFlag,
  jsonFlag,
  directoryFlag,
] as const;
