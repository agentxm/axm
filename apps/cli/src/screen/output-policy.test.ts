import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Stdio from "effect/Stdio";
import * as ConfigProvider from "effect/ConfigProvider";
import { terminalPolicy } from "./output-policy.js";

describe("terminal capabilities", () => {
  it.effect.each([
    { env: { AXM_NO_ANIMATION: "true" }, color: true, prompt: true },
    { env: { AXM_NO_ANIMATION: "false" }, color: true, prompt: true },
    { env: { AXM_NO_ANIMATION: "0" }, color: true, prompt: true },
    { env: { AXM_NO_ANIMATION: "yes" }, color: true, prompt: true },
    { env: { CI: "true" }, color: false, prompt: true },
    { env: { TERM: "dumb" }, color: false, prompt: false },
    { env: { NO_COLOR: "1", FORCE_COLOR: "1" }, color: false, prompt: true },
    { env: { FORCE_COLOR: "1" }, color: true, prompt: true },
    { env: { FORCE_COLOR: "0" }, color: false, prompt: true },
    { env: { FORCE_COLOR: "" }, color: false, prompt: true },
  ])("detects each stream with $env", ({ env, color, prompt }) =>
    Effect.gen(function* () {
      const policy = yield* terminalPolicy.pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnvRecord(env, { preserveEmptyStrings: true }),
        ),
      );
      expect(policy.colors).toEqual({ stdout: false, stderr: color });
      expect(policy.motion).toBe(!("AXM_NO_ANIMATION" in env && env.AXM_NO_ANIMATION === "true"));
      expect(policy.interactive).toBe(prompt);
      expect(policy.activity).toBe(prompt && !("CI" in env));
    }).pipe(
      Effect.provide(
        Stdio.layerTest({
          stdinIsTerminal: Effect.succeed(true),
          stdoutIsTerminal: Effect.succeed(false),
          stderrIsTerminal: Effect.succeed(true),
        }),
      ),
    ),
  );
});
