import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { withNativeInstallerFixture } from "../test-support/native-installer-fixture.js";

describe.skipIf(process.platform === "win32")("Verified product installation", () => {
  it.effect("accepts download bytes matching the selected artifact checksum", () =>
    Effect.promise((signal) =>
      withNativeInstallerFixture(async (fixture) => {
        const result = await fixture.install();
        expect(result.exitCode, result.stdout + result.stderr).toBe(0);
        expect(fixture.requests).toContain(`/valid/${fixture.artifactName}`);
        expect(fixture.requests).toContain("/valid/SHA256SUMS");
        const installed = path.join(fixture.userHome, ".axm", "bin", "axm");
        expect(fs.readFileSync(installed)).toEqual(fixture.executable);
        const verification = await fixture.runShell(`"${installed}" --version`);
        expect(verification.exitCode, verification.stderr).toBe(0);
        expect(verification.stdout.trim()).toBe(fixture.version);
      }, signal),
    ),
  );

  it.effect("rejects altered download bytes before creating an installed executable", () =>
    Effect.promise((signal) =>
      withNativeInstallerFixture(async (fixture) => {
        const result = await fixture.install({ corruptDownload: true });
        expect(result.exitCode).not.toBe(0);
        expect(result.stdout + result.stderr).toMatch(/checksum mismatch/iu);
        expect(fixture.requests).toContain(`/corrupt/${fixture.artifactName}`);
        expect(fixture.requests).toContain("/corrupt/SHA256SUMS");
        expect(fs.existsSync(path.join(fixture.userHome, ".axm", "bin", "axm"))).toBe(false);
      }, signal),
    ),
  );
});
