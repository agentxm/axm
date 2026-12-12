import * as path from "node:path";
import { fileURLToPath } from "node:url";

export type InstallTestMode = "bash" | "powershell" | "cmd";

export const repoRoot = path.resolve(fileURLToPath(new URL("../..", import.meta.url)), "..");

const cliDistDir = path.join(repoRoot, "apps", "cli", "dist");

/** Output of `cli:compile-host` — the host platform binary only. */
export const hostBinaryDir = path.join(cliDistDir, "host-bin");

const resolveHostBinaryName = (): string => {
  switch (process.platform) {
    case "darwin":
      if (process.arch === "arm64") {
        return "axm-darwin-arm64";
      }

      if (process.arch === "x64") {
        return "axm-darwin-x64";
      }

      break;

    case "linux":
      if (process.arch === "arm64") {
        return "axm-linux-arm64";
      }

      if (process.arch === "x64") {
        return "axm-linux-x64";
      }

      break;

    case "win32":
      if (process.arch === "x64") {
        return "axm-windows-x64.exe";
      }

      break;
  }

  throw new Error(
    `No compiled axm binary target for host platform ${process.platform}/${process.arch}.`,
  );
};

/**
 * Which binary the smoke suite is executing. Each target that runs the suite
 * declares its own subject: `cli-e2e:binary-smoke` tests what `cli:compile-host`
 * just produced, and `cli-e2e:binary-smoke-artifact` tests an externally
 * identified artifact named by `AXM_BINARY_PATH`.
 */
const resolveBinarySubject = (env: Readonly<NodeJS.ProcessEnv>): "artifact" | "compiled" => {
  const declaredSubject = env["AXM_BINARY_SOURCE"];

  if (declaredSubject === undefined || declaredSubject.length === 0) {
    return "compiled";
  }

  if (declaredSubject === "artifact" || declaredSubject === "compiled") {
    return declaredSubject;
  }

  throw new Error(
    `Unsupported AXM_BINARY_SOURCE "${declaredSubject}": expected "artifact" or "compiled".`,
  );
};

/**
 * Binary under test for the smoke suite.
 *
 * In `artifact` mode the artifact identity is a hard requirement: an absent
 * `AXM_BINARY_PATH` is a named failure, never a silent fallback to whatever
 * binary happens to sit in the compile output directory. In `compiled` mode the
 * path is derived from the `cli:compile-host` output directory and `AXM_BINARY_PATH`
 * is ignored, because that target is cached and an ambient environment variable
 * is not part of its cache key.
 * Throws for an unknown source or an unsupported compilation host.
 *
 * @example
 * ```ts
 * import { resolveBinaryPath } from "@agentxm/test-support/distribution-targets";
 * resolveBinaryPath({ AXM_BINARY_SOURCE: "artifact", AXM_BINARY_PATH: "/tmp/axm" });
 * ```
 */
export const resolveBinaryPath = (env: Readonly<NodeJS.ProcessEnv>): string => {
  if (resolveBinarySubject(env) === "compiled") {
    return resolveHostBinaryPath();
  }

  const identifiedArtifact = env["AXM_BINARY_PATH"];

  if (identifiedArtifact === undefined || identifiedArtifact.length === 0) {
    throw new Error(
      "cli-e2e:binary-smoke-artifact requires an identified artifact: set AXM_BINARY_PATH to the binary under test.",
    );
  }

  return identifiedArtifact;
};

/**
 * Host binary staged by `cli:compile-host` for host lifecycle and smoke checks.
 * Throws for an unsupported host platform or architecture. No file existence check is
 * performed.
 *
 * @example
 * ```ts
 * import { resolveHostBinaryPath } from "@agentxm/test-support/distribution-targets";
 * const binary = resolveHostBinaryPath();
 * ```
 */
export const resolveHostBinaryPath = (): string =>
  path.join(hostBinaryDir, resolveHostBinaryName());

/**
 * Select the installer shell. Missing or unknown modes use PowerShell on Windows and Bash on
 * other platforms.
 *
 * @example
 * ```ts
 * import { resolveInstallMode } from "@agentxm/test-support/distribution-targets";
 * resolveInstallMode({ AXM_INSTALL_TEST_MODE: "cmd" }); // "cmd"
 * ```
 */
export const resolveInstallMode = (env: Readonly<NodeJS.ProcessEnv>): InstallTestMode => {
  const explicitMode = env["AXM_INSTALL_TEST_MODE"];

  if (explicitMode === "bash" || explicitMode === "powershell" || explicitMode === "cmd") {
    return explicitMode;
  }

  return process.platform === "win32" ? "powershell" : "bash";
};
