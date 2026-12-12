import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { ChildProcess } from "effect/process";
import { Argument, Command } from "effect/cli";
import { sourceCli } from "./run.js";
import { userError, styleFlags } from "./shared.js";

/** Every scenario runs the source CLI with an isolated home and local data. */
export const scenarios = [
  { name: "help", args: ["--help"] },
  { name: "command-help", args: ["update", "--help"] },
  { name: "version", args: ["--version"] },
  { name: "usage-error", args: ["update", "--prevew"] },
  { name: "setup", args: ["setup", "--scope", "project"] },
  { name: "setup-preview", args: ["setup", "--preview", "--non-interactive"] },
  { name: "setup-unattended", args: ["setup", "--non-interactive"] },
  { name: "first-install", args: ["install", "./examples"] },
  { name: "first-install-failed", args: ["install", "./examples", "--skill", "review"] },
  { name: "first-install-partial", args: ["install", "./examples", "--all"] },
  { name: "install", args: ["install", "./examples"], configured: true },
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
] satisfies ReadonlyArray<{ name: string; args: ReadonlyArray<string>; configured?: boolean }>;

export const runScenario = (name: string, flags: { ascii: boolean; plain: boolean }) =>
  Effect.gen(function* () {
    const example = scenarios.find((item) => item.name === name);
    if (example === undefined)
      return yield* userError("Unknown scenario. Run pnpm lab scenario to list them.");
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-lab-" });
    const home = path.join(root, "home");
    const cwd = path.join(root, "project");
    yield* fs.makeDirectory(home);
    for (const skill of ["review", "triage"]) {
      const source = path.join(cwd, "examples", skill);
      yield* fs.makeDirectory(source, { recursive: true });
      yield* fs.writeFileString(
        path.join(source, "SKILL.md"),
        `---\nname: ${skill}\ndescription: Example ${skill} skill\n---\n# ${skill}\n`,
      );
    }
    if (example.configured === true)
      yield* fs.writeFileString(path.join(cwd, "axm.json"), JSON.stringify({ agents: ["codex"] }));
    if (name === "first-install-failed" || name === "first-install-partial") {
      // A pre-existing, unowned skill blocks installation after setup succeeds.
      const directory = path.join(cwd, ".agents", "skills", "review");
      yield* fs.makeDirectory(directory, { recursive: true });
      yield* fs.writeFileString(
        path.join(directory, "SKILL.md"),
        "# Existing local review skill\n",
      );
    }
    const run = (args: ReadonlyArray<string>, prepare = false) =>
      ChildProcess.make("bun", [sourceCli.path, ...args], {
        cwd,
        stdin: "inherit",
        stdout: prepare ? "ignore" : "inherit",
        stderr: "inherit",
        extendEnv: false,
        env: {
          PATH: process.env["PATH"],
          TERM: process.env["TERM"],
          LANG: process.env["LANG"],
          HOME: home,
          AXM_USER_HOME: home,
          AXM_NO_UPDATE_CHECK: "1",
          AXM_TELEMETRY: "0",
          AXM_ASCII: flags.ascii ? "1" : process.env["AXM_ASCII"],
          NO_COLOR: flags.plain ? "1" : process.env["NO_COLOR"],
        },
      });
    if (name === "current") {
      const seed = yield* run(["install", "./examples", "--all", "--non-interactive"], true);
      if ((yield* seed.exitCode) !== 0)
        return yield* userError("Could not prepare the installed examples.");
    }
    yield* Console.error(`$ axm ${example.args.join(" ")}`);
    const child = yield* run(example.args);
    yield* Console.error(`[exit ${String(yield* child.exitCode)}]`);
  }).pipe(Effect.scoped);

export const scenarioCommand = Command.make(
  "scenario",
  {
    name: Argument.String("name").pipe(Argument.optional),
    ...styleFlags,
  },
  (flags) =>
    flags.name._tag === "Some"
      ? runScenario(flags.name.value, flags)
      : Console.log(scenarios.map((s) => s.name + "  axm " + s.args.join(" ")).join("\n")),
).pipe(
  Command.withDescription(
    "Run a real command in a disposable project. Omit the name to list scenarios.",
  ),
);
