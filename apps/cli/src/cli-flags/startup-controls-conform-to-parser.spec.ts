import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { Argument, CliOutput, Command } from "effect/cli";
import { defineSpecification } from "@agentxm/specification-metadata";

import {
  axmGlobalFlags,
  plainFlag,
  jsonFlag,
  promptAvailability,
  quietFlag,
  debugFlag,
  verboseFlag,
  offlineFlag,
} from "./index.js";
import { startupControls } from "./startup-controls.js";
import { baseLayer } from "../runtime.js";

export const specification = defineSpecification({
  requirement: "cli/startup-controls-conform-to-parser",
  title: "Startup controls agree with Effect CLI before dispatch",
  statement:
    "AXM shall use the registered CLI grammar for JSON output, diagnostic precedence, credential stdout protection and offline posture, including clustered aliases, explicit Boolean values, negation and the option terminator, reserve credential stdout even on failure, and leave invalid or repeated arguments to the parser.",
  class: "functional",
  role: "interface",
  goals: ["machine-automation", "actionable-diagnostics"],
  methods: ["contract", "decision-table"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const values = ["true", "yes", "on", "1", "y", "false", "no", "off", "0", "n"] as const;

const forms = (name: string) => [
  [name],
  ...values.flatMap((value) => [[name, value], [`${name}=${value}`]]),
  ...(name.startsWith("--") ? [[`--no-${name.slice(2)}`]] : []),
];

describe("Startup Boolean grammar", () => {
  it.effect("agrees with the parsed settings and command inputs", () =>
    Effect.gen(function* () {
      for (const argv of [
        ...[
          "--json",
          "-j",
          "--verbose",
          "-v",
          "--quiet",
          "-q",
          "--debug",
          "--offline",
          "--plain",
          "-qj",
          "-jv",
        ].flatMap(forms),
        ["--j", "--q", "--v"],
        ["--json", "--no-plain", "--offline"],
        ["--plain", "-j=false"],
        ["-vj", "--debug", "-q"],
        ["-qj=off", "--offline=false"],
        ["--debug", "-jq", "false"],
        ["--non-interactive=false", "-vj"],
      ]) {
        const startup = startupControls(argv);
        let invoked = false;
        const command = Command.make("probe", { plain: plainFlag }, ({ plain }) =>
          Effect.gen(function* () {
            invoked = true;
            const machine = Option.getOrElse(yield* jsonFlag, () => false);
            const detail = (yield* quietFlag)
              ? "quiet"
              : (yield* debugFlag)
                ? "debug"
                : (yield* verboseFlag)
                  ? "verbose"
                  : "normal";
            expect(startup.format, argv.join(" ")).toBe(machine && !plain ? "json" : "text");
            expect(startup.verbosity, argv.join(" ")).toBe(detail);
            expect(startup.offline, argv.join(" ")).toBe(yield* offlineFlag);
            if (machine) expect(yield* promptAvailability).toBe(false);
          }),
        ).pipe(Command.withGlobalFlags(axmGlobalFlags));
        yield* Command.runWith(command, { version: "0.0.0-test" })(argv);
        expect(invoked, argv.join(" ")).toBe(true);
      }
    }).pipe(Effect.provide(baseLayer)),
  );

  it.effect("keeps requested diagnostics on parser rejections without granting dispatch", () =>
    Effect.gen(function* () {
      const command = Command.make("probe", {}, () => Effect.die("Unexpected dispatch")).pipe(
        Command.withGlobalFlags(axmGlobalFlags),
      );
      for (const argv of [
        ["-jj"],
        ["--no-json", "-j"],
        ["-j", "--debug=bad"],
        ["-j", "--no-offline=false"],
      ]) {
        const result = yield* Command.runWith(command, { version: "test", renderErrors: false })(
          argv,
        ).pipe(
          Effect.provideService(CliOutput.Presenter, { present: () => Effect.void }),
          Effect.result,
        );
        expect(result._tag).toBe("Failure");
        expect(startupControls(argv).format).toBe("json");
      }
    }).pipe(Effect.provide(baseLayer)),
  );

  it.effect("recognizes every built-in action that would write to reserved stdout", () =>
    Effect.gen(function* () {
      const command = Command.make("probe", { plain: plainFlag }, () =>
        Effect.die("Unexpected dispatch"),
      ).pipe(Command.withGlobalFlags(axmGlobalFlags));
      for (const flag of [
        "-jh",
        "-vh",
        "--h",
        "--help",
        "--version",
        "--no-help",
        "--help=false",
        "--version=off",
      ]) {
        const argv = ["--plain", flag];
        const events: CliOutput.Presenter.Event[] = [];
        yield* Command.runWith(command, { version: "test" })(argv).pipe(
          Effect.provideService(CliOutput.Presenter, {
            present: (event) =>
              Effect.sync(() => {
                events.push(event);
              }),
          }),
        );
        expect(events.map((event) => event._tag)).toEqual([
          flag.includes("version") ? "Version" : "Help",
        ]);
        const controls = startupControls(argv);
        expect(controls.rejection, flag).toContain("--plain");
        expect(controls.format).toBe("text");
      }
    }).pipe(Effect.provide(baseLayer)),
  );

  it.effect("leaves trailing operands intact and out of startup controls", () =>
    Effect.gen(function* () {
      const operands = ["--offline", "-jv", "--plain", "--help"];
      const argv = ["--", ...operands];
      const command = Command.make(
        "probe",
        { args: Argument.String("args").pipe(Argument.variadic()) },
        ({ args }) =>
          Effect.gen(function* () {
            expect(args).toEqual(operands);
            expect(yield* offlineFlag).toBe(false);
            expect(yield* jsonFlag).toEqual(Option.none());
            expect(yield* verboseFlag).toBe(false);
          }),
      ).pipe(Command.withGlobalFlags(axmGlobalFlags));
      yield* Command.runWith(command, { version: "test" })(argv);
      expect(startupControls(argv)).toMatchObject({
        offline: false,
        format: "text",
        verbosity: "normal",
        rejection: undefined,
      });
    }).pipe(Effect.provide(baseLayer)),
  );
});
