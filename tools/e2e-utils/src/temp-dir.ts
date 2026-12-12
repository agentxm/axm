import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export interface TempDirContext {
  readonly path: string;
  /** Remove the directory and its contents recursively. Filesystem errors throw. */
  readonly cleanup: () => void;
}

/**
 * Create an empty directory under the resolved system temporary directory. Pass a filename
 * prefix without separators. Creation and cleanup throw on filesystem errors.
 *
 * @example
 * ```ts
 * import { createTempDir, runCommand } from "@agentxm/client-e2e-utils";
 * const dir = createTempDir("axm-home-");
 * try {
 *   await runCommand(process.execPath, ["--version"], { cwd: dir.path });
 * } finally {
 *   dir.cleanup();
 * }
 * ```
 */
export function createTempDir(prefix = "axm-e2e-"): TempDirContext {
  const tempPath = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix));

  return {
    path: tempPath,
    cleanup: () => {
      fs.rmSync(tempPath, {
        recursive: true,
        force: true,
        maxRetries: process.platform === "win32" ? 3 : 0,
      });
    },
  };
}
