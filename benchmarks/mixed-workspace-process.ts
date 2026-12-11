import { execFileSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import * as Effect from "effect/Effect";

export const gitRevision = (checkout: string) =>
  execFileSync("git", ["rev-parse", "HEAD"], { cwd: checkout, encoding: "utf8" }).trim();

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
    TMPDIR: fs.realpathSync(os.tmpdir()),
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
  return yield* Effect.promise(
    (signal) =>
      new Promise<{ argv: string[]; ms: number; stdout: string; stderr: string; code: number }>(
        (resolve, reject) => {
          const start = performance.now();
          const child = spawn("binary" in subject ? subject.binary : process.execPath, argv, {
            cwd: fixture.workspace,
            env,
            stdio: ["ignore", "pipe", "pipe"],
            signal,
            timeout: 180_000,
          });
          const stdout: Buffer[] = [];
          const stderr: Buffer[] = [];
          let duration: number | undefined;
          child.stdout.on("data", (bytes: Buffer) => stdout.push(bytes));
          child.stderr.on("data", (bytes: Buffer) => stderr.push(bytes));
          child.once("error", reject);
          child.once("exit", () => {
            duration = performance.now() - start;
          });
          child.once("close", (code) => {
            if (duration === undefined) {
              reject(new Error("CLI process exited without a clock observation"));
              return;
            }
            resolve({
              argv,
              ms: duration,
              code: code ?? -1,
              stdout: Buffer.concat(stdout).toString("utf8"),
              stderr: Buffer.concat(stderr).toString("utf8"),
            });
          });
        },
      ),
  );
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
