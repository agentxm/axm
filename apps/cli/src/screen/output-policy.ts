import { axmBooleanEnabled, ciEnabled, envOption } from "@agentxm/host-primitives";
import { TerminalCapabilities } from "effect/cli";
import * as Effect from "effect/Effect";
import * as Stdio from "effect/Stdio";
import * as Option from "effect/Option";
import * as ConfigProvider from "effect/ConfigProvider";
import { asciiGlyphs, unicodeGlyphs } from "./glyphs.js";
import type { Palette } from "./identity.js";

// A truecolor terminal can have either background. Never query stdin or guess
// from the application name. Only use conventional black/white background hints.
const paletteFor = (env: NodeJS.ProcessEnv): Palette => {
  const theme = env["AXM_THEME"];
  const force = env["FORCE_COLOR"];
  if (theme === "ansi" || force === "1" || force === "2") return "ansi";
  if (theme === "dark" || theme === "light") return theme;
  const truecolor = force === "3" || /^(truecolor|24bit)$/iu.test(env["COLORTERM"] ?? "");
  if (!truecolor) return "ansi";
  const background = env["COLORFGBG"]?.split(";").at(-1);
  if (background === "0") return "dark";
  if (background === "7" || background === "15") return "light";
  return "ansi";
};

// Effect checks stdout. AXM sends questions and diagnostics to stderr, which
// may be a different terminal or a pipe. Never send escapes into either pipe.
const capabilities = (stdio: Stdio.Stdio, tty: Effect.Effect<boolean>) =>
  Effect.service(TerminalCapabilities.TerminalCapabilities).pipe(
    Effect.provide(TerminalCapabilities.layer),
    Effect.provideService(Stdio.Stdio, Stdio.make({ ...stdio, stdoutIsTerminal: tty })),
  );

const outputPolicy = (env: NodeJS.ProcessEnv) =>
  Effect.gen(function* () {
    const stdio = yield* Stdio.Stdio;
    const stdout = yield* capabilities(stdio, stdio.stdoutIsTerminal);
    const stderr = yield* capabilities(stdio, stdio.stderrIsTerminal);
    const locales = [env["LC_ALL"], env["LC_CTYPE"], env["LANG"]].filter(
      (value): value is string => value !== undefined && value !== "",
    );
    const ascii =
      axmBooleanEnabled(env["AXM_ASCII"]) ||
      env["TERM"] === "dumb" ||
      (locales.length > 0 && !locales.some((value) => /utf-?8/iu.test(value)));
    const force = env["FORCE_COLOR"];
    const allowColor =
      force !== "0" &&
      force !== "false" &&
      force !== "" &&
      (!ciEnabled(env["CI"]) || force !== undefined);
    return {
      palette: paletteFor(env),
      emoji: !ascii && !ciEnabled(env["CI"]) && axmBooleanEnabled(env["AXM_EMOJI"], true),
      colors: {
        stdout: allowColor && stdout.canColor && (yield* stdio.stdoutIsTerminal),
        stderr: allowColor && stderr.canColor && (yield* stdio.stderrIsTerminal),
      },
      glyphs: ascii ? asciiGlyphs : unicodeGlyphs,
      interactive: stderr.canPrompt,
      motion: !axmBooleanEnabled(env["AXM_NO_ANIMATION"]),
      activity: stderr.canAnimate && !ciEnabled(env["CI"]),
    };
  }).pipe(Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord(env)));

const variable = (name: string) => Effect.map(envOption(name), Option.getOrUndefined);

// Capabilities read the same snapshot as AXM for both channels. Even when
// configuration fails, the error renderer must work without escapes or prompts.
export const terminalPolicy = Effect.all({
  NO_COLOR: variable("NO_COLOR"),
  FORCE_COLOR: variable("FORCE_COLOR"),
  TERM: variable("TERM"),
  LC_ALL: variable("LC_ALL"),
  LC_CTYPE: variable("LC_CTYPE"),
  LANG: variable("LANG"),
  AXM_ASCII: variable("AXM_ASCII"),
  AXM_EMOJI: variable("AXM_EMOJI"),
  AXM_NO_ANIMATION: variable("AXM_NO_ANIMATION"),
  AXM_THEME: variable("AXM_THEME"),
  COLORFGBG: variable("COLORFGBG"),
  COLORTERM: variable("COLORTERM"),
  CI: variable("CI"),
}).pipe(
  Effect.flatMap(outputPolicy),
  Effect.catchTag("ConfigError", () =>
    Effect.succeed({
      colors: { stdout: false, stderr: false },
      palette: "ansi" as const,
      emoji: false,
      glyphs: asciiGlyphs,
      interactive: false,
      motion: false,
      activity: false,
    }),
  ),
);
