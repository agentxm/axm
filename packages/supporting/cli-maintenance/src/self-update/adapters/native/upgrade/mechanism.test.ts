import { join } from "node:path";
import { Homebrew, Script, Unknown } from "../../../domain/index.js";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as semver from "semver";

import {
  LOCAL_VERSION,
  TARGET_VERSION,
  commandExited,
  runUpgradeTrial,
  type SubprocessInvocation,
} from "../testing.js";

describe("delegated upgrades", () => {
  it.effect("uses bounded read-only queries to resolve an ambiguous npm layout", () =>
    Effect.gen(function* () {
      const trial = yield* runUpgradeTrial({
        method: new Unknown({
          reason: "ambiguous",
          detectionSource: "package-layout",
          launcher: {
            path: join(process.cwd(), "bin", "axm"),
            realPath: join(
              process.cwd(),
              "node_modules",
              "axm.sh",
              "dist",
              "src",
              "npm-launcher.js",
            ),
          },
          confidence: "low",
        }),
        respond: (invocation: SubprocessInvocation) => {
          if (invocation.executable === "npm" && invocation.args.join(" ") === "root -g") {
            return commandExited(join(process.cwd(), "node_modules"));
          }
          if (invocation.executable === "npm" && invocation.args.join(" ") === "prefix -g") {
            return commandExited(process.cwd());
          }
          if (
            (invocation.executable === "pnpm" && invocation.args.join(" ") === "root -g") ||
            (invocation.executable === "yarn" && invocation.args.join(" ") === "global dir")
          ) {
            return commandExited("", 1);
          }
          return undefined;
        },
      });

      expect(trial.assessment).toMatchObject({
        disposition: "upgraded",
        ownership: { method: "npm", source: "package-manager-query" },
      });
      expect(trial.calls).toContainEqual(
        expect.objectContaining({
          executable: "npm",
          args: ["install", "-g", `axm.sh@${TARGET_VERSION}`],
        }),
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("does not mutate when Homebrew's formula is ahead of the selected target", () =>
    Effect.gen(function* () {
      const ahead = semver.inc(TARGET_VERSION, "patch") ?? "999.0.1";
      const trial = yield* runUpgradeTrial({
        method: new Homebrew({ execPath: `/opt/homebrew/Cellar/axm/${LOCAL_VERSION}/bin/axm` }),
        formulaVersion: ahead,
      });

      expect(trial.assessment).toMatchObject({
        disposition: "installer-leading",
        mutation: { state: "not-attempted" },
      });
      expect(
        trial.calls.some(
          (invocation) =>
            invocation.executable === "brew" &&
            (invocation.args[0] === "upgrade" || invocation.args[0] === "reinstall"),
        ),
      ).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});

describe("upgrade preview", () => {
  it.effect("runs nothing for a script installation", () =>
    Effect.gen(function* () {
      const trial = yield* runUpgradeTrial({
        method: new Script({ execPath: "/usr/local/bin/axm" }),
        preview: true,
      });
      expect(trial.assessment.ownership.method).toBe("script");
      expect(trial.calls).toEqual([]);
      expect(trial.installMetaWrites).toEqual([]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
