import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { withNativeInstallerFixture } from "../test-support/native-installer-fixture.js";

describe.skipIf(process.platform === "win32")("Malformed checksum manifests", () => {
  it.effect("refuses a manifest whose other entry is malformed before installing", () =>
    Effect.promise((signal) =>
      withNativeInstallerFixture(async (fixture) => {
        const result = await fixture.install({ malformedManifestEntry: true });
        expect(result.exitCode).not.toBe(0);
        expect(result.stderr).toContain("SHA256SUMS contains a malformed entry");
        expect(fs.existsSync(path.join(fixture.userHome, ".axm", "bin", "axm"))).toBe(false);
      }, signal),
    ),
  );

  it.effect("keeps the installed executable when a later manifest is malformed", () =>
    Effect.promise((signal) =>
      withNativeInstallerFixture(async (fixture) => {
        const initial = await fixture.install();
        expect(initial.exitCode, initial.stdout + initial.stderr).toBe(0);
        const result = await fixture.install({ malformedManifestEntry: true });
        expect(result.exitCode).not.toBe(0);
        expect(fs.readFileSync(path.join(fixture.userHome, ".axm", "bin", "axm"))).toEqual(
          fixture.executable,
        );
      }, signal),
    ),
  );
});
