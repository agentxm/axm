/** A real competing workspace marker appears after the selected directory enters quarantine.
 * Only the challenged process can replay its prior successful native status, once. */
import { mock } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const store = path.join(process.cwd(), "agent_extensions");
const selected = process.env["AXM_REPLAY_RETIREMENT"];
const output = process.env["AXM_REPLAY_RECEIPT"];
if (!output || !selected?.startsWith(store + path.sep))
  throw new Error("The retirement challenge needs a disposable package and receipt.");
const marker = path.join(store, "axm.json");
const replay = process.env["AXM_REPLAY_PRIOR_STAT"] === "1";
let renamed = false,
  challenged = false;
const saved = new Map<string, { status: unknown; version: string }>();

// Effect's native rename uses Node's callback port. Plant the marker only after the
// OS moved the selected entry into the independently allocated quarantine.
const rename = fs.rename;
Object.defineProperty(fs, "rename", {
  value: new Proxy(rename, {
    apply(method, self, [from, to, callback]: unknown[]) {
      if (
        from !== selected ||
        typeof to !== "string" ||
        typeof callback !== "function" ||
        path.basename(to) !== "entry" ||
        !path.basename(path.dirname(to)).startsWith(".axm-retired-")
      )
        return Reflect.apply(method, self, [from, to, callback]);
      return Reflect.apply(method, self, [
        from,
        to,
        function (this: unknown, error: unknown) {
          if (error == null && !renamed && fs.existsSync(to) && !fs.existsSync(selected)) {
            fs.writeFileSync(marker, "independent workspace", { flag: "wx" });
            renamed = true;
          }
          return Reflect.apply(callback, this, [error]);
        },
      ]);
    },
  }),
});
Object.defineProperty(fs.promises, "stat", {
  value: new Proxy(fs.promises.stat, {
    async apply(method, self, args: readonly unknown[]) {
      const status = await Reflect.apply(method, self, args);
      if (args[0] !== store || !status?.isDirectory()) return status;
      const options = JSON.stringify(args[1] ?? null),
        version = String(status.ctimeNs ?? status.ctimeMs);
      if (!renamed) saved.set(options, { status, version });
      else if (!challenged) {
        const before = saved.get(options);
        if (before && before.version !== version) {
          challenged = true;
          fs.writeFileSync(
            output,
            JSON.stringify({
              operation: "promises.stat",
              prior: before.version,
              current: version,
              replay,
            }),
          );
          if (replay) return before.status;
        }
      }
      return status;
    },
  }),
});
mock.module("node:fs", () => ({ ...fs, default: fs }));
mock.module("node:fs/promises", () => ({ ...fs.promises, default: fs.promises }));
