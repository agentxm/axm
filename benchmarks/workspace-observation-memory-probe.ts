// Keep the timing path free of filesystem interception and forced garbage collection.
import * as fs from "node:fs";
import * as path from "node:path";
import { heapStats } from "bun:jsc";
import { mock } from "bun:test";

const output = process.env["AXM_WIDE_SAMPLE"];
if (!output) throw new Error("The wide workspace sample needs an output file.");
const profile = process.env["AXM_WIDE_PROFILE"] === "1";
const tree = path.join(process.cwd(), "wide-tree");
const witness = path.join(tree, "directory-0000");
const holder = path.join(process.cwd(), ".axm", "tmp", "workspace-transition.lock", "holder.json");
const walks = { locked: 0, unlocked: 0 };
let listings = 0;
let samples = 0;
let peakRetainedBytes = 0;
const takeSample = () => {
  Bun.gc(true);
  samples++;
  peakRetainedBytes = Math.max(peakRetainedBytes, heapStats().heapSize);
};
if (profile) {
  const record = <F extends (...args: never[]) => unknown>(actual: F) =>
    new Proxy(actual, {
      apply(target, receiver, args: Parameters<F>) {
        const directory: unknown = args[0];
        if (typeof directory === "string" && directory.startsWith(tree + path.sep)) {
          if (directory === witness) walks[fs.existsSync(holder) ? "locked" : "unlocked"]++;
          if (++listings % 128 === 0) takeSample();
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
  const timer = setInterval(takeSample, 150);
  timer.unref();
}
process.on("exit", () => {
  if (profile) takeSample();
  const usage = process.resourceUsage();
  fs.writeFileSync(
    output,
    JSON.stringify({
      walks,
      listings,
      samples,
      peakRetainedBytes,
      finalRetainedBytes: profile ? heapStats().heapSize : 0,
      peakRssKiB: usage.maxRSS,
      cpuMicros: usage.userCPUTime + usage.systemCPUTime,
    }),
  );
});
