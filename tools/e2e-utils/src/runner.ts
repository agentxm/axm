import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import { execa } from "execa";

import { withoutLocalGitEnvironment } from "./git-environment.js";

export interface CliResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

export interface RunCliOptions {
  readonly cwd?: string | undefined;
  /** Undefined removes an inherited variable from the child environment. */
  readonly env?: Readonly<Record<string, string | undefined>> | undefined;
  /** Subprocess budget in milliseconds. Defaults to ten minutes. */
  readonly timeout?: number | undefined;
  /** Keep output exactly as written, including its final newline. */
  readonly exactOutput?: boolean | undefined;
  /** Close the read end of stdout at spawn, so the process's first stdout write fails. */
  readonly closedStdout?: boolean | undefined;
}

// E2E commands run concurrently and can exceed two minutes under load even
// when the command is healthy. Keep the subprocess budget aligned with the
// longest explicit Vitest E2E ceiling so Execa does not SIGTERM a live Effect
// runtime and turn resource contention into a misleading interruption.
const DEFAULT_TIMEOUT = 600_000;

const resolveArtifactPath = (artifactPath: string | URL): string =>
  artifactPath instanceof URL
    ? fileURLToPath(artifactPath)
    : path.resolve(process.cwd(), artifactPath);

/**
 * Build the complete environment for a CLI fixture, including its own Git and
 * Actions identity overrides. The launcher must disable environment merging.
 *
 * @example
 * ```ts
 * import { isolatedCliEnvironment } from "@agentxm/client-e2e-utils";
 * const env = isolatedCliEnvironment({ HOME: "/tmp/fixture" });
 * ```
 */
export const isolatedCliEnvironment = (env: RunCliOptions["env"] = {}) => {
  // Bun warns when FORCE_COLOR and NO_COLOR are both present. The e2e runner
  // intentionally sets NO_COLOR so stderr channel-contract tests stay stable.
  // eslint-disable-next-line no-restricted-properties -- E2E runner needs parent env for child process
  const { FORCE_COLOR: _forceColor, ...parentEnvWithGitContext } = process.env;
  const parentEnv = withoutLocalGitEnvironment(parentEnvWithGitContext);

  return {
    ...parentEnv,
    CI: "",
    // A temporary HOME does not isolate the OS credential store. Use the
    // restricted-file tier unless a fixture provides its own native store.
    SSH_CLIENT: "fixture",
    AXM_TOKEN: "",
    AXM_TOKEN_FILE: "",
    // A test runner in a GitHub Actions job granted `id-token: write` must not
    // hand that job's identity to every CLI it starts; a test that wants
    // trusted publishing supplies its own.
    ACTIONS_ID_TOKEN_REQUEST_URL: "",
    ACTIONS_ID_TOKEN_REQUEST_TOKEN: "",
    ...env,
    NO_COLOR: "1",
    AXM_TELEMETRY: "0",
  };
};

/**
 * Run a command in the isolated E2E environment. Git must be available when importing the
 * runner. Setup errors may reject. Nonzero exits are returned with both output channels. An
 * absent exit code maps to 1.
 *
 * @example
 * ```ts
 * import { runCommand } from "@agentxm/client-e2e-utils";
 * const { exitCode, stdout } = await runCommand(process.execPath, ["--version"]);
 * ```
 */
export const runCommand = async (
  command: string,
  args: ReadonlyArray<string>,
  options: RunCliOptions = {},
): Promise<CliResult> => {
  const {
    cwd = process.cwd(),
    env = {},
    timeout = DEFAULT_TIMEOUT,
    exactOutput = false,
    closedStdout = false,
  } = options;
  const subprocess = execa(command, [...args], {
    cwd,
    env: isolatedCliEnvironment(env),
    extendEnv: false,
    timeout,
    reject: false,
    stripFinalNewline: !exactOutput,
  });
  if (closedStdout) subprocess.stdout?.destroy();
  const result = await subprocess;

  return {
    exitCode: result.exitCode ?? 1,
    stdout: typeof result.stdout === "string" ? result.stdout : String(result.stdout),
    stderr: typeof result.stderr === "string" ? result.stderr : String(result.stderr),
  };
};

/**
 * Bind a built CLI script to the parent toolchain's Bun runtime. Each invocation rejects
 * missing scripts or failed runtime discovery. Child failures are reported through the
 * command result.
 *
 * @example
 * ```ts
 * import { createCliRunner } from "@agentxm/client-e2e-utils";
 * const run = createCliRunner("./apps/cli/dist/src/main.js");
 * await run(["--help"]);
 * ```
 */
export const createCliRunner = (artifactPath: string | URL) => {
  // Resolve the real runtime before a test replaces HOME, PATH or cwd. A
  // version-manager shim belongs to the parent toolchain, not to the isolated
  // CLI process whose stdout and stderr the test observes.
  const runtimeCwd = process.cwd();
  const runtimeEnv = isolatedCliEnvironment();
  let runtimePath: Promise<string> | undefined;

  const resolveRuntimePath = async (): Promise<string> => {
    const result = await execa("bun", ["--print", "process.execPath"], {
      cwd: runtimeCwd,
      env: {
        ...runtimeEnv,
        // Toolchain preparation is an explicit repository prerequisite.
        MISE_AUTO_INSTALL: "false",
        MISE_NOT_FOUND_AUTO_INSTALL: "false",
        MISE_NOT_FOUND_SYSTEM_FALLBACK: "false",
      },
      extendEnv: false,
      timeout: DEFAULT_TIMEOUT,
    });
    const executable = result.stdout.trim();
    if (!path.isAbsolute(executable) || !fs.existsSync(executable)) {
      throw new Error("Bun did not identify an absolute executable path for the E2E runtime.");
    }
    return executable;
  };

  return async (args: ReadonlyArray<string>, options: RunCliOptions = {}): Promise<CliResult> => {
    const cliPath = resolveArtifactPath(artifactPath);

    if (!fs.existsSync(cliPath)) {
      throw new Error(`Built CLI not found at ${cliPath}. Run the matching Nx build first.`);
    }

    // Share a pending or successful lookup. A failed shim must be retryable.
    runtimePath ??= resolveRuntimePath().catch((cause: unknown) => {
      runtimePath = undefined;
      throw cause;
    });
    return runCommand(await runtimePath, ["run", cliPath, ...args], options);
  };
};

/**
 * Bind a compiled executable to the E2E runner. Pass a path or file URL. Each invocation
 * rejects a missing artifact and returns the exit status and captured channels for a
 * completed process.
 *
 * @example
 * ```ts
 * import { createBinaryRunner } from "@agentxm/client-e2e-utils";
 * const run = createBinaryRunner(process.execPath);
 * await run(["--version"], { exactOutput: true });
 * ```
 */
export const createBinaryRunner =
  (artifactPath: string | URL) =>
  async (args: ReadonlyArray<string>, options: RunCliOptions = {}): Promise<CliResult> => {
    const binaryPath = resolveArtifactPath(artifactPath);

    if (!fs.existsSync(binaryPath)) {
      throw new Error(`Compiled binary not found at ${binaryPath}.`);
    }

    return runCommand(binaryPath, args, options);
  };
