import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { withNativeInstallerFixture } from "../test-support/native-installer-fixture.js";

describe.skipIf(process.platform === "win32")("Release download retries", () => {
  it.effect("retries artifact and checksum responses before installing verified bytes", () =>
    Effect.promise((signal) =>
      withNativeInstallerFixture(async (fixture) => {
        const result = await fixture.install({
          transientArtifactFailures: 2,
          transientManifestFailures: 1,
        });
        expect(result.exitCode, result.stdout + result.stderr).toBe(0);
        expect(
          fixture.requests.filter((request) => request.endsWith(`/${fixture.artifactName}`)),
        ).toHaveLength(3);
        expect(fixture.requests.filter((request) => request.endsWith("/SHA256SUMS"))).toHaveLength(
          2,
        );
        expect(fs.readFileSync(path.join(fixture.userHome, ".axm", "bin", "axm"))).toEqual(
          fixture.executable,
        );
      }, signal),
    ),
  );

  it.effect("stops after a bounded number of failures without replacing AXM", () =>
    Effect.promise((signal) =>
      withNativeInstallerFixture(async (fixture) => {
        const initial = await fixture.install();
        expect(initial.exitCode, initial.stdout + initial.stderr).toBe(0);
        const requestCount = fixture.requests.length;
        const result = await fixture.install({ transientArtifactFailures: 3 });
        expect(result.exitCode).not.toBe(0);
        expect(result.stderr).toContain("Failed to download");
        expect(
          fixture.requests
            .slice(requestCount)
            .filter((request) => request.endsWith(`/${fixture.artifactName}`)),
        ).toHaveLength(3);
        expect(fs.readFileSync(path.join(fixture.userHome, ".axm", "bin", "axm"))).toEqual(
          fixture.executable,
        );
      }, signal),
    ),
  );
});
