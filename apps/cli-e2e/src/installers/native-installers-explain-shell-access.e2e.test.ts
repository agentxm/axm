import * as path from "node:path";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { withNativeInstallerFixture } from "../test-support/native-installer-fixture.js";

describe.skipIf(process.platform === "win32")("Actionable installer guidance", () => {
  it.effect.each(["default", "custom"] as const)(
    "prints usable commands for the %s directory",
    (selection) =>
      Effect.promise((signal) =>
        withNativeInstallerFixture(async (fixture) => {
          const directory =
            selection === "custom"
              ? fixture.customDirectory
              : path.join(fixture.userHome, ".axm", "bin");
          const result = await fixture.install(
            selection === "custom" ? { installDirectory: directory } : {},
          );
          expect(result.exitCode, result.stdout + result.stderr).toBe(0);
          const lines = (result.stdout + result.stderr).split("\n").map((line) => line.trim());
          const pathCommand = `export PATH="${directory}:$PATH"`;
          const verifyCommand = `"${path.join(directory, "axm")}" --version`;
          expect(lines).toContain(pathCommand);
          expect(lines).toContain(verifyCommand);
          // Execute only the exact expected fixture commands after matching them.
          const throughPath = await fixture.runShell(`${pathCommand}\naxm --version`);
          const throughAbsolutePath = await fixture.runShell(verifyCommand);
          for (const observation of [throughPath, throughAbsolutePath]) {
            expect(observation.exitCode, observation.stderr).toBe(0);
            expect(observation.stdout.trim()).toBe(fixture.version);
          }
        }, signal),
      ),
  );
});
