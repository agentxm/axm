import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { withNativeInstallerFixture } from "../test-support/native-installer-fixture.js";

describe.skipIf(process.platform === "win32")("Selected native install directory", () => {
  it.effect("installs the verified bytes in an absolute custom directory containing spaces", () =>
    Effect.promise((signal) =>
      withNativeInstallerFixture(async (fixture) => {
        const result = await fixture.install({ installDirectory: fixture.customDirectory });
        expect(result.exitCode, result.stdout + result.stderr).toBe(0);
        const installed = path.join(fixture.customDirectory, "axm");
        expect(fs.readFileSync(installed)).toEqual(fixture.executable);
        expect(fs.statSync(installed).size).toBeGreaterThan(0);
        expect(fs.existsSync(path.join(fixture.userHome, ".axm", "bin", "axm"))).toBe(false);
        expect(fixture.requests).toContain(`/valid/${fixture.artifactName}`);
        expect(fixture.requests).toContain("/valid/SHA256SUMS");
      }, signal),
    ),
  );
});
