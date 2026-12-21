import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";

import { makeEnvironmentProcessFixture } from "./test-support/environment-process-fixture.js";
import { makeInstallerSelectionFixture } from "./test-support/installer-selection-fixture.js";
import { snapshotTree } from "@agentxm/test-support";

describe("Application-resource home", () => {
  it.skipIf(process.platform === "win32")(
    "the shell installer puts its default executable and metadata under the override",
    async () => {
      const fixture = makeInstallerSelectionFixture();
      try {
        const before = snapshotTree(fixture.platformHome);
        const result = await fixture.install(fixture.selectedVersion, AbortSignal.timeout(30_000));
        expect(result.exitCode, result.stdout + result.stderr).toBe(0);
        const executable = path.join(fixture.applicationHome, ".axm/bin/axm");
        expect(fs.readFileSync(executable)).toEqual(fixture.selectedBytes);
        const metadata: unknown = JSON.parse(
          fs.readFileSync(path.join(fixture.applicationHome, ".axm/install-meta.json"), "utf8"),
        );
        expect(metadata).toMatchObject({ method: "script", executablePath: executable });
        expect(snapshotTree(fixture.platformHome)).toEqual(before);
      } finally {
        fixture.cleanup();
      }
    },
  );
  it("creates the user workspace under the override and leaves the platform home untouched", async () => {
    const fixture = makeEnvironmentProcessFixture();
    try {
      fs.mkdirSync(path.join(fixture.platformHome, ".axm", "workspace"), { recursive: true });
      fs.writeFileSync(
        path.join(fixture.platformHome, ".axm", "workspace", "axm.json"),
        "invalid platform settings must not be consulted",
      );
      // The process runner uses Bun, whose first launch populates its own cache.
      // Establish that runtime precondition before comparing application writes.
      const warmup = await fixture.run(["--version"]);
      expect(warmup.exitCode, warmup.stdout + warmup.stderr).toBe(0);
      const platformBefore = snapshotTree(fixture.platformHome);
      const projectBefore = snapshotTree(fixture.invoking);
      const result = await fixture.run([
        "init",
        "--scope",
        "user",
        "--agent",
        "claude-code",
        "--yes",
        "--json",
        "--non-interactive",
      ]);
      expect(result.exitCode, result.stdout + result.stderr).toBe(0);
      const settings: unknown = JSON.parse(
        fs.readFileSync(path.join(fixture.applicationHome, ".axm/workspace/axm.json"), "utf8"),
      );
      expect(settings).toMatchObject({ agents: ["claude-code"] });
      expect(snapshotTree(fixture.platformHome)).toEqual(platformBefore);
      expect(snapshotTree(fixture.invoking)).toEqual(projectBefore);
    } finally {
      fixture.cleanup();
    }
  });

  // The live-adapter example — the credential, pending-device-login and
  // install-metadata services reading back the selected home while populated
  // platform resources stay untouched — composes `@agentxm/registry-access/adapters`
  // and `@agentxm/cli-maintenance/self-update/composition/native`. An end-to-end project observes only shipped
  // artifacts and may not declare a dependency on product source
  // (`system/architecture/e2e-observes-only-shipped-artifacts`), so it runs
  // unchanged beside the composition root that selects those homes, in
  // `apps/cli/src/environment-relocates-user-resources.test.ts`.
});
