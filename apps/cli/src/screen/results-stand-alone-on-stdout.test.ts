import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { Npm } from "@agentxm/cli-maintenance/self-update/domain";

import { runUpgradeCommand, TARGET_VERSION } from "../test-support/upgrade-harness.js";

describe("Primary results on stdout", () => {
  it.effect("captures an upgrade's owner, delegated command and verified version", () =>
    Effect.gen(function* () {
      const run = yield* runUpgradeCommand({
        method: new Npm({ importUrl: "file:///npm/axm" }),
        human: true,
      });
      expect(run.stdout).toMatch(/Install\smethod\s+npm/u);
      expect(run.stdout).toMatch(/Ran\s+npm install -g axm\.sh@/u);
      expect(run.stdout).toMatch(/Verified\s{2,}/u);
      expect(run.stdout).toContain(TARGET_VERSION);
    }),
  );

  it.effect("captures a preview even though no mutation completed", () =>
    Effect.gen(function* () {
      const run = yield* runUpgradeCommand({ human: true, preview: true });
      expect(run.stdout).toContain(TARGET_VERSION);
      expect(run.stdout).toMatch(/Install\smethod\s+Homebrew/u);
      expect(run.installMetaWrites).toHaveLength(0);
    }),
  );

  it.effect.each([false, true])("captures failure evidence with quiet=%s", (quiet) =>
    Effect.gen(function* () {
      const run = yield* runUpgradeCommand({
        method: new Npm({ importUrl: "file:///npm/axm" }),
        human: true,
        quiet,
        respond: (invocation) =>
          invocation.executable === "npm" && invocation.args[0] === "install"
            ? {
                executionState: "exited",
                exitCode: 1,
                stdout: "",
                stderr: "npm ERR! permission denied",
              }
            : undefined,
      });
      expect(run.stdout).toContain("npm ERR! permission denied");
      expect(run.stdout).toContain("npm install -g");
    }),
  );
});
