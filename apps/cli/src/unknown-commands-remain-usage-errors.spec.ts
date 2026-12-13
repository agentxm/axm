import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";

import { parserRejection } from "./test-support/parser-probe.js";
import { validateCommandPath } from "./validate-command-path.js";
import { rootCommand } from "./app.js";
import { baseLayer } from "./runtime.js";
import { classifyError } from "./cli-runtime/handle-error.js";

export const specification = defineSpecification({
  requirement: "cli/unknown-commands-remain-usage-errors",
  title: "Help and version flags do not make unknown commands valid",
  statement:
    "An invocation containing an unknown root or nested command, including a retired command, shall fail with usage exit code 2 and contextual command recovery in human and JSON output, even when help or version is requested. Help for a supported command shall remain available without its required operands.",
  class: "functional",
  role: "experience",
  goals: ["knowledge-access"],
  boundary: "memory",
  boundaryRationale:
    "The real command grammar and error classification are checked in process; built CLI exits and output channels are bound at apps/cli-e2e/src/unknown-command-help.e2e.test.ts.",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Unknown command help", () => {
  for (const command of [["find"], ["skills", "bogus"]]) {
    it.effect(
      `${command.join(" ")} preserves the same parser diagnostic with help or version`,
      () =>
        Effect.gen(function* () {
          for (const format of ["text", "json"] as const) {
            const output = format === "json" ? ["--json"] : [];
            const ordinary = yield* parserRejection([...command, ...output]);
            const expected = classifyError(ordinary, format);
            for (const flag of ["--help", "-h", "--version"]) {
              const argv = [...command, flag, ...output];
              const result = yield* validateCommandPath(rootCommand, argv).pipe(
                Effect.provide(baseLayer),
                Effect.result,
              );
              if (Result.isSuccess(result)) {
                return yield* Effect.die(
                  new Error(`Accepted unknown command: axm ${argv.join(" ")}`),
                );
              }
              expect(result.failure, argv.join(" ")).toEqual(ordinary);
              const actual = classifyError(result.failure, format);
              expect(actual.exitCode).toBe(2);
              expect(actual.stderr).toEqual(expected.stderr);
              expect(actual.stdout).toEqual(expected.stdout);
              expect(actual.stderr?.join("\n")).toContain(
                command.length > 1 ? "axm skills --help" : "axm --help",
              );
            }
          }
        }),
    );
  }
});
