import { describe, expect, it } from "@effect/vitest";

import * as Effect from "effect/Effect";
import { Command } from "effect/cli";

import { handleHelpPath } from "./command.js";
import { makeTestScreen } from "../../test-support/test-screen.js";

const root = Command.make("axm").pipe(
  Command.withSubcommands([
    Command.make("skills").pipe(
      Command.withAlias("sk"),
      Command.withSubcommands([Command.make("install")]),
    ),
  ]),
);

describe("Unknown help path recovery", () => {
  for (const [path, help] of [
    [["unknown"], "axm --help"],
    [["skills", "install", "extra"], "axm skills install --help"],
    [["sk", "unknown"], "axm skills --help"],
    [["unknown", "skills"], "axm --help"],
  ] as const) {
    it.effect(`${path.join(" ")} offers ${help}`, () =>
      Effect.gen(function* () {
        const error = yield* Effect.flip(
          handleHelpPath(path, root).pipe(Effect.provide(makeTestScreen().layer)),
        );
        expect(error).toMatchObject({
          _tag: "AppError",
          code: "not_found",
          suggestions: [{ cmd: help }, { cmd: "axm help" }],
        });
      }),
    );
  }

  it.effect("a valid alias delegates to canonical command help", () =>
    Effect.gen(function* () {
      const signal = yield* Effect.flip(
        handleHelpPath(["sk", "install"], root).pipe(Effect.provide(makeTestScreen().layer)),
      );
      expect(signal).toMatchObject({
        _tag: "ShowHelp",
        commandPath: ["axm", "skills", "install"],
        errors: [],
      });
    }),
  );
});
