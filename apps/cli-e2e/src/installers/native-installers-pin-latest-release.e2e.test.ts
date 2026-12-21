import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { makeInstallerSelectionFixture } from "../test-support/installer-selection-fixture.js";
import { snapshotTree } from "@agentxm/test-support";

describe.skipIf(process.platform === "win32")("Latest installer release", () => {
  it.effect("resolves latest once and pins both artifact and checksum reads", () =>
    Effect.promise(async (signal) => {
      const fixture = makeInstallerSelectionFixture();
      try {
        const before = snapshotTree(fixture.platformHome);
        const result = await fixture.install("", signal);
        expect(result.exitCode, result.stdout + result.stderr).toBe(0);
        const base = `https://releases.axm.sh/cli-v${fixture.newerVersion}`;
        expect(fixture.readRequests()).toEqual([
          "https://releases.axm.sh/latest.txt",
          `${base}/axm-${process.platform}-${process.arch}`,
          `${base}/SHA256SUMS`,
        ]);
        expect(fs.readFileSync(path.join(fixture.applicationHome, ".axm/bin/axm"))).toEqual(
          fixture.latestBytes,
        );
        expect(snapshotTree(fixture.platformHome)).toEqual(before);
      } finally {
        fixture.cleanup();
      }
    }),
  );
});
