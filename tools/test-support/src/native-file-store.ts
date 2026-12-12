import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import type { FileStore } from "./file-store.js";

/**
 * Access real files during synchronous fixture setup and inspection. I/O failures throw. Use
 * disposable directories for writes and remove them after each test.
 *
 * @example
 * ```ts
 * import { makeNativeFileStore } from "@agentxm/test-support";
 * const files = makeNativeFileStore();
 * const dir = files.makeTempDirectory("axm-");
 * files.remove(dir);
 * ```
 */
export const makeNativeFileStore = (): FileStore => ({
  exists: fs.existsSync,
  makeDirectory: (target) => void fs.mkdirSync(target, { recursive: true }),
  makeTempDirectory: (prefix) => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix))),
  readDirectory: (target) =>
    fs.readdirSync(target, { withFileTypes: true }).map((entry) => ({
      name: entry.name,
      type: entry.isSymbolicLink() ? "symlink" : entry.isDirectory() ? "directory" : "file",
    })),
  readFile: (target) => new Uint8Array(fs.readFileSync(target)),
  readFileString: (target) => fs.readFileSync(target, "utf8"),
  readLink: fs.readlinkSync,
  realPath: fs.realpathSync,
  remove: (target) => void fs.rmSync(target, { recursive: true, force: true }),
  type: (target) => {
    const entry = fs.lstatSync(target, { throwIfNoEntry: false });
    if (entry === undefined) return undefined;
    if (entry.isSymbolicLink()) return "symlink";
    return entry.isDirectory() ? "directory" : "file";
  },
  writeFile: fs.writeFileSync,
});
