// @effect-diagnostics unstableApiUsage:off — Use the same capability detection as Effect CLI help.
import { axmBooleanEnabled, ciEnabled, envOption } from "@agentxm/host-primitives";
import { TerminalCapabilities } from "effect/cli";
import * as Effect from "effect/Effect";
import * as Stdio from "effect/Stdio";
import * as Option from "effect/Option";
import * as ConfigProvider from "effect/ConfigProvider";
import { asciiGlyphs, unicodeGlyphs } from "./glyphs.js";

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
      colors: {
        stdout: allowColor && stdout.canColor && (yield* stdio.stdoutIsTerminal),
        stderr: allowColor && stderr.canColor && (yield* stdio.stderrIsTerminal),
      },
      glyphs: ascii ? asciiGlyphs : unicodeGlyphs,
      interactive: stderr.canPrompt,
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
  CI: variable("CI"),
}).pipe(
  Effect.flatMap(outputPolicy),
  Effect.catchTag("ConfigError", () =>
    Effect.succeed({
      colors: { stdout: false, stderr: false },
      glyphs: asciiGlyphs,
      interactive: false,
    }),
  ),
);
