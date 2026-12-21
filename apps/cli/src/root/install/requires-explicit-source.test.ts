import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { CliError } from "effect/cli";

import { captureHelpDoc } from "../../test-support/command-tree-test-helpers.js";
import { parserRejection, probeFlag } from "../../test-support/parser-probe.js";
import { toJsonHelpDoc } from "../../cli-runtime/index.js";

const routes = [
  [],
  ["skills"],
  ["mcps"],
  ["subagents"],
  ["hooks"],
  ["rules"],
  ["knowledge"],
  ["packs"],
] as const;

describe("Explicit installation source", () => {
  for (const prefix of routes) {
    const path = [...prefix, "install"];
    it.effect(`requires a source on axm ${path.join(" ")}`, () =>
      Effect.gen(function* () {
        const failure = yield* parserRejection(path);
        expect(CliError.isCliError(failure)).toBe(true);
        if (CliError.isCliError(failure) && failure._tag === "ShowHelp") {
          expect(
            failure.errors.some(
              (error) => error._tag === "MissingArgument" && error.argument === "source",
            ),
          ).toBe(true);
        } else return yield* Effect.die(new Error("Expected missing-source parser rejection"));
        const help = toJsonHelpDoc(yield* captureHelpDoc(path));
        expect(help.args).toContainEqual(
          expect.objectContaining({ name: "source", required: true }),
        );
        expect(help.usage).toBe(`axm ${path.join(" ")} [flags] <source>`);
        expect(yield* probeFlag(path, "--reinstall")).toBe("unrecognized");
      }),
    );
  }
});
