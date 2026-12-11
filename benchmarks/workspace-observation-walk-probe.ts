import * as fs from "node:fs";
import * as path from "node:path";
import { mock } from "bun:test";

const output = process.env["AXM_WIDE_SAMPLE"];
if (!output) throw new Error("The wide workspace sample needs an output file.");
const tree = path.join(process.cwd(), "wide-tree");
const witness = path.join(tree, "directory-0000");
const holder = path.join(process.cwd(), ".axm", "tmp", "workspace-transition.lock", "holder.json");
const walks = { locked: 0, unlocked: 0 };
let listings = 0;
const record = <F extends (...args: never[]) => unknown>(actual: F) =>
  new Proxy(actual, {
    apply(target, receiver, args: Parameters<F>) {
      const directory: unknown = args[0];
      if (typeof directory === "string" && directory.startsWith(tree + path.sep)) {
        if (directory === witness) walks[fs.existsSync(holder) ? "locked" : "unlocked"]++;
        listings++;
      }
      return Reflect.apply(target, receiver, args);
    },
  });
const promises = { ...fs.promises, readdir: record(fs.promises.readdir) };
const measured = {
  ...fs,
  readdir: record(fs.readdir),
  readdirSync: record(fs.readdirSync),
  promises,
};
mock.module("node:fs", () => ({ ...measured, default: measured }));
mock.module("node:fs/promises", () => ({ ...promises, default: promises }));
process.on("exit", () => fs.writeFileSync(output, JSON.stringify({ walks, listings })));
