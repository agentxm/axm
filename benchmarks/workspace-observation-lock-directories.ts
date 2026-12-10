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
  type Directory = { file: string; inode: string; root: string };
  const pending = new Map<string, Map<string, Directory>>();
  const confirmed = new Map<string, string>();
  const owned = new Map<
    string,
    { creation: string; transition: string; inode: string; root: string }
  >();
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
    const root = identity(workspace);
    if (!inode || !root) return;
    const entries = pending.get(transition) ?? new Map<string, Directory>();
    entries.set(invocation, { file, inode, root });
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
      for (const [id, item] of entries) {
        if (identity(item.file) !== item.inode || identity(workspace) !== item.root) continue;
        confirmed.set(id, transition);
        owned.set(item.file, { creation: id, transition, inode: item.inode, root: item.root });
      }
    } catch {
      // An interrupted or foreign lock does not witness successful completion.
    }
    pending.delete(transition);
  };
  const removing = (transition: string, file: string) => {
    const entry = owned.get(file);
    if (
      entry?.transition !== transition ||
      identity(file) !== entry.inode ||
      identity(workspace) !== entry.root
    )
      return undefined;
    try {
      if (lstat(holder, { throwIfNoEntry: false })) return undefined;
      return entry.creation;
    } catch {
      return undefined;
    }
  };
  return {
    removing,
    created,
    stamped,
    grantFor: (creation: string) => confirmed.get(creation),
    scratchDir,
    holder,
  };
};
