import { measureProcess, MeasurementError } from "./measure-process.js";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import * as Effect from "effect/Effect";
import * as ChildProcess from "effect/process/ChildProcess";
import { runVerificationCommand } from "../scripts/verification-process.js";

export const gitRevision = (checkout: string) =>
  runVerificationCommand(ChildProcess.make("git", ["rev-parse", "HEAD"], { cwd: checkout })).pipe(
    Effect.map(({ stdout }) => stdout.trim()),
  );

export interface Workspace {
  readonly workspace: string;
  readonly home: string;
}

export const runMixedCli = Effect.fnUntraced(function* (
  subject: { binary: string } | { checkout: string; transpilerCache: string },
  fixture: Workspace,
  args: readonly string[],
  trace?: { readonly receipt: string; readonly revision: string },
  options?: { readonly json?: boolean; readonly environment?: Readonly<Record<string, string>> },
) {
  const argv =
    "binary" in subject
      ? [...args]
      : ["--conditions=axm-source", path.join(subject.checkout, "apps/cli/src/main.ts"), ...args];
  if (options !== undefined || args.length !== 1 || args[0] !== "--version") {
    if (options?.json !== false) argv.push("--json");
    argv.push("--non-interactive");
  }
  const env: NodeJS.ProcessEnv = {
    PATH: process.env["PATH"],
    HOME: fixture.home,
    AXM_USER_HOME: fixture.home,
    XDG_CACHE_HOME: path.join(fixture.home, "cache"),
    TMPDIR: yield* Effect.try({
      try: () => fs.realpathSync(os.tmpdir()),
      catch: (cause) =>
        new MeasurementError({ message: "Cannot resolve the benchmark temp directory.", cause }),
    }),
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
    NO_COLOR: "1",
    CI: "1",
    AXM_NO_UPDATE_CHECK: "1",
    AXM_TELEMETRY: "0",
    ...("checkout" in subject
      ? { BUN_RUNTIME_TRANSPILER_CACHE_PATH: subject.transpilerCache }
      : {}),
    ...options?.environment,
  };
  if (trace) {
    env["AXM_TRACE"] = "1";
    env["AXM_TRACE_RECEIPT"] = trace.receipt;
    env["AXM_TRACE_BUILD_REVISION"] = trace.revision;
    if (process.env["AXM_TRACE_ENDPOINT"])
      env["AXM_TRACE_ENDPOINT"] = process.env["AXM_TRACE_ENDPOINT"];
    if (process.env["AXM_TRACE_API_KEY"])
      env["AXM_TRACE_API_KEY"] = process.env["AXM_TRACE_API_KEY"];
  }
  const { code, exitMs, stdout, stderr } = yield* measureProcess({
    command: "binary" in subject ? subject.binary : process.execPath,
    args: argv,
    cwd: fixture.workspace,
    env,
    timeoutMillis: 180_000,
  });
  return {
    argv,
    ms: exitMs,
    code: code ?? -1,
    stdout: stdout.toString("utf8"),
    stderr: stderr.toString("utf8"),
  };
});

export const runSource = (
  checkout: string,
  fixture: Workspace,
  args: readonly string[],
  transpilerCache: string,
  trace?: { readonly receipt: string; readonly revision: string },
  options?: { readonly json?: boolean; readonly environment?: Readonly<Record<string, string>> },
) => runMixedCli({ checkout, transpilerCache }, fixture, args, trace, options);

export const jsonFile = (file: string, value: unknown) =>
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");

export const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const lower = sorted[Math.floor((sorted.length - 1) / 2)];
  const upper = sorted[Math.floor(sorted.length / 2)];
  if (lower === undefined || upper === undefined)
    throw new Error("Median needs at least one observation");
  return (lower + upper) / 2;
};
