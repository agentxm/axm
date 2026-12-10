import { lstatSync, readFileSync, realpathSync } from "node:fs";
import * as path from "node:path";

const lstat = lstatSync,
  read = readFileSync,
  realpath = realpathSync,
  parse = JSON.parse;

/** Only the two lock-directory ancestors that actually carried this invocation's stamped
 * holder can account for an admission before the workspace transition was held. */
export const observeLockDirectoryGrants = (workspace: string) => {
  const runtimeDir = path.join(workspace, ".axm"),
    scratchDir = path.join(runtimeDir, "tmp");
  const holder = path.join(scratchDir, "workspace-transition.lock", "holder.json");
  const pending = new Map<string, Map<string, { file: string; inode: string }>>();
  const confirmed = new Map<string, string>();
  const identity = (file: string) => {
    try {
      const stat = lstat(file, { bigint: true, throwIfNoEntry: false });
      return stat?.isDirectory() && stat.ino > 0n && realpath(file) === file
        ? [stat.dev, stat.ino, stat.birthtimeNs, stat.mode].join("/")
        : undefined;
    } catch {
      return undefined;
    }
  };
  const created = (transition: string, invocation: string, file: string) => {
    if (file !== runtimeDir && file !== scratchDir) return;
    const inode = identity(file);
    if (!inode) return;
    const entries = pending.get(transition) ?? new Map<string, { file: string; inode: string }>();
    entries.set(invocation, { file, inode });
    pending.set(transition, entries);
  };
  const stamped = (transition: string, file: string, supplied: unknown) => {
    const entries = pending.get(transition);
    if (
      file !== holder ||
      !entries ||
      !(typeof supplied === "string" || supplied instanceof Uint8Array)
    )
      return;
    try {
      if (!lstat(file).isFile() || realpath(file) !== file) return;
      const content = read(file);
      if (!content.equals(Buffer.from(supplied))) return;
      const record: unknown = parse(content.toString("utf8"));
      if (
        !record ||
        typeof record !== "object" ||
        !("pid" in record) ||
        record.pid !== process.pid ||
        !("token" in record) ||
        typeof record.token !== "string" ||
        !/^[0-9a-f]{32}$/u.test(record.token)
      )
        return;
      for (const [id, item] of entries)
        if (identity(item.file) === item.inode) confirmed.set(id, transition);
    } catch {
      // An interrupted or foreign lock does not witness successful completion.
    }
    pending.delete(transition);
  };
  return {
    created,
    stamped,
    grantFor: (creation: string) => confirmed.get(creation),
    scratchDir,
    holder,
  };
};
