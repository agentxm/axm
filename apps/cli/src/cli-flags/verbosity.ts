import * as Layer from "effect/Layer";
import type * as LogLevel from "effect/LogLevel";
import * as Context from "effect/Context";

export type VerbosityLevel = "quiet" | "normal" | "verbose" | "debug";

const LevelOrder = {
  quiet: 0,
  normal: 1,
  verbose: 2,
  debug: 3,
} as const satisfies Record<VerbosityLevel, number>;

export class Verbosity extends Context.Service<
  Verbosity,
  {
    readonly level: VerbosityLevel;
    readonly isAtLeast: (min: VerbosityLevel) => boolean;
  }
>()("axm.sh/cli-flags/verbosity") {}

export const makeVerbosityLayer = (level: VerbosityLevel): Layer.Layer<Verbosity> =>
  Layer.succeed(Verbosity, {
    level,
    isAtLeast: (min) => LevelOrder[level] >= LevelOrder[min],
  });

export const verbosityToLogLevel = (level: VerbosityLevel, machine: boolean): LogLevel.LogLevel => {
  switch (level) {
    case "quiet":
      return "Warn";
    case "normal":
      return "Info";
    case "verbose":
      // Human verbose detail comes from presenters. Machine logs retain their levels.
      return machine ? "Debug" : "Info";
    case "debug":
      return "Trace";
  }
};
