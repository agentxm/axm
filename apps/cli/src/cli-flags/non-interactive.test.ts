import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { afterEach, describe, expect, it } from "@effect/vitest";
import { isNonInteractive, nonInteractiveFlag } from "./non-interactive.js";
import { promptAvailability } from "./interactivity.js";

describe("interaction configuration precedence", () => {
  const originalStdin = process.stdin;
  afterEach(() => Object.defineProperty(process, "stdin", { value: originalStdin }));

  // Without an explicit flag, CI forbids prompting even on a terminal, and a
  // stdin that is not a terminal forbids it outside CI.
  it.effect.each([
    { ci: "true", tty: true },
    { ci: "false", tty: false },
  ])("resolves injected CI=$ci and stdin tty=$tty as non-interactive", ({ ci, tty }) =>
    Effect.gen(function* () {
      Object.defineProperty(process, "stdin", { value: { isTTY: tty }, configurable: true });
      expect(yield* isNonInteractive).toBe(true);
      expect(yield* promptAvailability).toBe(false);
    }).pipe(
      Effect.provide(
        Layer.mergeAll(
          Layer.succeed(nonInteractiveFlag, Option.none()),
          ConfigProvider.layer(ConfigProvider.fromEnv({ env: { CI: ci } })),
        ),
      ),
    ),
  );
});
