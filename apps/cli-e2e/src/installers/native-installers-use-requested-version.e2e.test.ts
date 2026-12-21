import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { makeInstallerSelectionFixture } from "../test-support/installer-selection-fixture.js";
import { snapshotTree } from "@agentxm/test-support";

describe.skipIf(process.platform === "win32")("Exact installer release", () => {
  it.effect(
    "uses immutable coordinates even when the mutable release contains a newer valid executable",
    () =>
      Effect.promise(async (signal) => {
        const fixture = makeInstallerSelectionFixture();
        try {
          const before = snapshotTree(fixture.platformHome);
          const result = await fixture.install(fixture.selectedVersion, signal);
          expect(result.exitCode, result.stdout + result.stderr).toBe(0);
          const base = `https://releases.axm.sh/cli-v${fixture.selectedVersion}`;
          expect([...fixture.readRequests()].sort()).toEqual(
            [`${base}/SHA256SUMS`, `${base}/axm-${process.platform}-${process.arch}`].sort(),
          );
          expect(fs.readFileSync(path.join(fixture.applicationHome, ".axm/bin/axm"))).toEqual(
            fixture.selectedBytes,
          );
          expect(snapshotTree(fixture.platformHome)).toEqual(before);
        } finally {
          fixture.cleanup();
        }
      }),
  );

  it.effect(
    "refuses checksum-valid bytes whose reported version differs from the requested release",
    () =>
      Effect.promise(async (signal) => {
        const fixture = makeInstallerSelectionFixture();
        try {
          fixture.serveDifferentReportedVersion();
          const result = await fixture.install(fixture.selectedVersion, signal);
          expect(result.exitCode).not.toBe(0);
          expect(result.stderr).toContain(fixture.selectedVersion);
          expect(result.stderr).toContain(fixture.newerVersion);
          expect(fs.existsSync(path.join(fixture.applicationHome, ".axm/bin/axm"))).toBe(false);
          expect(fs.existsSync(path.join(fixture.applicationHome, ".axm/install-meta.json"))).toBe(
            false,
          );
        } finally {
          fixture.cleanup();
        }
      }),
  );
});
