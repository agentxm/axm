import { constants } from "node:os";
import { asciiGlyphs } from "../../src/screen/glyphs.js";
import { workspaceChanges } from "../../src/test-support/lab/observations.js";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Random from "effect/Random";
import * as Result from "effect/Result";
import * as Stdio from "effect/Stdio";
import { Argument, Command, Flag, Prompt } from "effect/cli";
import { parseKeySteps } from "@agentxm/test-support/key-steps";
import { snapshotProtectedState } from "@agentxm/test-support/protected-state";
import { ptyIsSupported } from "@agentxm/test-support/pty";
import { prepare, type Scenario } from "./fixture.js";
import { execute, type Review } from "./inspect.js";
import { userError, styleFlags, sizeFlag, resolveSize, type LabStyle } from "./shared.js";

const transferInstall = { args: ["install", "@test/skills/review"], registry: true };
const steady = {
  ...transferInstall,
  name: "install-steady",
  pace: "steady",
  condition: "steady transfer · 6s",
};
const stalled = {
  ...transferInstall,
  name: "install-stall",
  pace: "stalled",
  condition: "4s pause at 60% · 6s",
};

export const scenarios: readonly Scenario[] = [
  {
    name: "install-retry",
    args: ["install", "@test/skills/review"],
    registry: true,
    condition: "503 then retry · 2s",
  },
  {
    name: "install-slow",
    args: ["install", "@test/skills/review"],
    registry: true,
    condition: "delayed metadata · 2.6s",
  },
  steady,
  stalled,
  {
    name: "workspace-busy",
    args: ["install", "./examples", "--all"],
    configured: true,
    condition: "real transition lock · 4.5s",
  },
  {
    name: "sync-partial",
    args: ["sync"],
    registry: true,
    condition: "deny triage · recovery available",
  },
  {
    name: "sync-interrupt",
    args: ["sync"],
    registry: true,
    condition: "interrupt held download · 2s",
  },
  { name: "help", args: ["--help"] },
  { name: "command-help", args: ["update", "--help"] },
  { name: "version", args: ["--version"] },
  { name: "usage-error", args: ["update", "--prevew"] },
  { name: "init", question: "Select agents", args: ["init", "--scope", "project"] },
  { name: "init-preview", args: ["init", "--preview", "--non-interactive"] },
  { name: "init-unattended", args: ["init", "--non-interactive"] },
  { name: "first-install", question: "Select skills", args: ["install", "./examples"] },
  {
    name: "first-install-failed",
    question: "Select agents",
    args: ["install", "./examples", "--skill", "review"],
  },
  {
    name: "first-install-partial",
    question: "Select agents",
    args: ["install", "./examples", "--all"],
  },
  { name: "install", question: "Select skills", args: ["install", "./examples"], configured: true },
  { name: "preview", args: ["install", "./examples", "--all", "--preview"], configured: true },
  { name: "apply", args: ["install", "./examples", "--all"], configured: true },
  { name: "empty", args: ["list"], configured: true },
  { name: "current", args: ["update"], configured: true },
  { name: "no-change", args: ["update"], configured: true },
  { name: "quiet", args: ["install", "./examples", "--all", "--quiet"], configured: true },
  { name: "verbose", args: ["install", "./examples", "--all", "--verbose"], configured: true },
  { name: "debug", args: ["install", "./missing", "--all", "--debug"], configured: true },
  { name: "json", args: ["install", "./examples", "--all", "--json"], configured: true },
  {
    name: "quiet-json",
    args: ["install", "./examples", "--all", "--json", "--quiet"],
    configured: true,
  },
  { name: "json-error", args: ["install", "./missing", "--all", "--json"], configured: true },
  { name: "error", args: ["install", "./missing", "--all"], configured: true },
];

interface Style {
  readonly ascii: boolean;
  readonly plain: boolean;
}
const selected = (message: string, titles: readonly string[]) =>
  Prompt.run(
    Prompt.Select({ message, choices: titles.map((title) => ({ title, value: title })) }),
  ).pipe(Effect.catchTag("QuitError", () => Effect.succeed("Back")));

export const compareTransfers = (style: LabStyle) =>
  Effect.gen(function* () {
    const stdio = yield* Stdio.Stdio;
    if (
      !(yield* stdio.stdinIsTerminal) ||
      !(yield* stdio.stdoutIsTerminal) ||
      !(yield* stdio.stderrIsTerminal)
    )
      return yield* userError("Run lab compare in a terminal with all three streams attached.");

    const flags = { ascii: style.glyphs === asciiGlyphs, plain: !style.colors };
    const run = (label: string, example: typeof steady) =>
      Effect.scoped(
        Effect.gen(function* () {
          yield* Console.log(
            "\n" + label + style.glyphs.keySeparator + "preparing a fresh project...",
          );
          const fixture = yield* prepare(example, flags);
          const size = yield* resolveSize(Option.none());
          yield* Console.log("$ axm " + example.args.join(" "));
          const result = yield* execute(fixture.subject, example.args, {
            inspect: "direct",
            size,
            steps: [],
            frames: false,
          });
          if (result.signal !== null || result.code !== 0)
            return yield* userError(label + " did not finish successfully. Comparison cancelled.");
          const evidence = fixture.transfer?.();
          if (!evidence?.observed || !evidence.integrity)
            return yield* userError(label + " transfer could not be verified. Please try again.");
          return {
            integrity: evidence.integrity,
            reveal: [
              label,
              example.pace,
              "longest gap between server writes " + String(evidence.longestGap) + "ms",
            ].join(style.glyphs.keySeparator),
          };
        }),
      );

    const steadyFirst = yield* Random.nextBoolean;
    const a = yield* run("Run A", steadyFirst ? steady : stalled);
    const b = yield* run("Run B", steadyFirst ? stalled : steady);
    if (a.integrity !== b.integrity)
      return yield* userError("The archives differed. Discard this comparison and try again.");
    yield* Console.log("\nWhat did you notice? Would you intervene?");
    const answer = yield* selected("Which transfer slowed down?", [
      "Couldn't tell",
      "Run A",
      "Run B",
    ]);
    if (answer === "Back") return;
    yield* Console.log(
      a.reveal + "\n" + b.reveal + "\nBoth schedules verified against the same archive.",
    );
  });

const runOnce = (
  example: Scenario,
  style: Style,
  args: readonly string[],
  review: Review,
  picker: boolean,
) =>
  Effect.scoped(
    Effect.gen(function* () {
      if (
        review.inspect === "tty" &&
        example.question &&
        !review.steps.length &&
        !args.includes("--json") &&
        !args.includes("--non-interactive")
      ) {
        const script = "await:" + example.question + ",ctrl+c";
        yield* Console.log("Default prompt script   " + script);
        review = { ...review, steps: Result.getOrThrow(parseKeySteps(script)) };
      }
      const start = performance.now();
      if (picker) yield* Console.log("Preparing " + example.name + "…");
      const fixture = yield* prepare(example, style);
      const { subject } = fixture;
      const report = picker || review.inspect !== "direct";
      let recovering = false;
      for (;;) {
        const before = report ? snapshotProtectedState(subject.cwd) : undefined;
        if (report)
          yield* Console.log(
            `\nSource · ${example.name} · ${review.inspect} · ${recovering ? "recovery in same project" : "setup " + String(Math.round(performance.now() - start)) + "ms"}\n$ axm ${args.join(" ")}`,
          );
        const result = yield* execute(
          subject,
          args,
          review,
          recovering ? undefined : fixture.interruptOnFile,
        );
        if (before) {
          const condition = fixture.condition(result.output);
          if (!recovering && fixture.interruptOnFile)
            fixture.notes.push(result.interrupted ? "Sent SIGINT" : "SIGINT delivery unconfirmed");
          if (fixture.notes.length) yield* Console.log("── Fixture\n" + fixture.notes.join("\n"));
          const after = snapshotProtectedState(subject.cwd);
          const changes = workspaceChanges(before, after);
          yield* Console.log("── Protected workspace\n" + (changes.join("\n") || "Unchanged"));
          yield* Console.log(
            "AXM   " +
              (result.signal !== null
                ? "signal " + String(result.signal)
                : result.code === null
                  ? "status unknown"
                  : "exit " + String(result.code)) +
              "\nLab   " +
              condition +
              " · " +
              (result.incomplete
                ? "incomplete — " + result.incomplete
                : review.inspect === "direct"
                  ? "live"
                  : "capture complete"),
          );
        }
        if (!picker || recovering || !fixture.recover || result.incomplete || result.code === 0)
          return result;
        if (
          (yield* selected("Next step", ["Back", "Recover here · axm " + args.join(" ")])) ===
          "Back"
        )
          return result;
        fixture.recover();
        recovering = true;
      }
    }),
  );

export const browseScenario = (example: Scenario, style: Style) =>
  Effect.gen(function* () {
    let args = example.args;
    let inspect: Review["inspect"] = "direct";
    for (;;) {
      const size = yield* resolveSize(Option.none());
      yield* runOnce(example, style, args, { inspect, steps: [], size, frames: false }, true);
      const choice = yield* selected("Next run", [
        "Back",
        "Repeat fresh",
        "Change output mode",
        "Inspect fresh",
        "Run live",
      ]);
      if (choice === "Back") return;
      if (choice === "Change output mode") {
        const mode = yield* selected("Output", [
          "Normal",
          "--quiet",
          "--verbose",
          "--json",
          "--json --quiet",
        ]);
        if (mode === "Back") return;
        args = [
          ...example.args.filter(
            (arg) => !["--quiet", "--verbose", "--debug", "--json"].includes(arg),
          ),
          ...(mode === "Normal" ? [] : mode.split(" ")),
        ];
        if (inspect !== "direct")
          inspect = ptyIsSupported && !args.includes("--json") ? "tty" : "pipes";
      }
      if (choice === "Inspect fresh")
        inspect = ptyIsSupported && !args.includes("--json") ? "tty" : "pipes";
      if (choice === "Run live") inspect = "direct";
    }
  });

export const scenarioCommand = Command.make(
  "scenario",
  {
    name: Argument.String("name").pipe(Argument.optional),
    ...styleFlags,
    inspect: Flag.Literals("inspect", ["tty", "pipes"]).pipe(Flag.optional),
    steps: Flag.String("steps").pipe(Flag.optional),
    size: sizeFlag,
    frames: Flag.Boolean("frames").pipe(Flag.withDefault(false)),
    flags: Argument.String("output-flags").pipe(Argument.variadic()),
  },
  (flags) =>
    Effect.gen(function* () {
      const name = Option.getOrUndefined(flags.name);
      if (!name)
        return yield* Console.log(
          scenarios
            .map((s) => s.name + "  axm " + s.args.join(" ") + "  " + (s.condition ?? "local"))
            .join("\n"),
        );
      const example = scenarios.find((s) => s.name === name);
      if (!example)
        return yield* userError("Unknown scenario. Run pnpm run lab scenario to list cases.");
      const inspect = Option.getOrUndefined(flags.inspect) ?? "direct";
      if (
        inspect !== "tty" &&
        (flags.frames || Option.isSome(flags.size) || Option.isSome(flags.steps))
      )
        return yield* userError("Use --inspect tty for --frames, --size or --steps.");
      if (inspect === "tty" && !ptyIsSupported)
        return yield* userError("No PTY available. Use direct mode or --inspect pipes.");
      const steps = parseKeySteps(Option.getOrElse(flags.steps, () => ""));
      if (Result.isFailure(steps)) return yield* userError(steps.failure);
      const accepted = ["--json", "--verbose", "--quiet", "--non-interactive", "--debug"];
      if (flags.flags.some((flag) => !accepted.includes(flag)))
        return yield* userError("Allowed after -- are " + accepted.join(", "));
      const args = Array.from(new Set([...example.args, ...flags.flags]));
      if (args.includes("--quiet") && args.includes("--verbose"))
        return yield* userError("Choose quiet or verbose output.");
      const size = yield* resolveSize(flags.size);
      const result = yield* runOnce(
        example,
        flags,
        args,
        { inspect, size, steps: steps.success, frames: flags.frames },
        false,
      );
      const signal = result.signal;
      const signalNumber =
        typeof signal === "number"
          ? signal
          : Object.entries(constants.signals).find(([key]) => key === signal)?.[1];
      process.exitCode = result.incomplete
        ? 1
        : signalNumber
          ? 128 + signalNumber
          : (result.code ?? 1);
    }),
).pipe(
  Command.withDescription(
    "Run a source command with a disposable project. Use --inspect tty or pipes for a report and -- before AXM output flags.",
  ),
);
