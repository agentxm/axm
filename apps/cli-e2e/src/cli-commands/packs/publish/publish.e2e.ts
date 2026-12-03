/**
 * E2E tests for `axm packs publish` with dependency handling.
 *
 * Tests the --include-dependencies flag for publishing pack dependencies
 * alongside the pack itself to a local registry.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli } from "../../../utils.js";
import { refreshAuthoredWorkspacePackState } from "../../../e2e/workspace-pack-state.js";
import { initRegistryWorkspace } from "../../../test-support/registry-workspace.js";

/** Set up a workspace with registry source and owner. */
const setupWorkspace = (tempPath: string, registryPath: string, owner: string) =>
  initRegistryWorkspace({ path: tempPath, location: `file://${registryPath}`, owner });

/** Create an authored skill extension. */
const createManagedSkill = (tempPath: string, owner: string, name: string, version = "1.0.0") => {
  const extensionDir = path.join(tempPath, "skills", name);
  const srcDir = path.join(extensionDir, "src");
  fs.mkdirSync(srcDir, { recursive: true });
  fs.writeFileSync(
    path.join(srcDir, "SKILL.md"),
    `---\nname: "${name}"\ndescription: "Test skill"\n---\n\n# ${name}\n`,
  );
  fs.writeFileSync(
    path.join(extensionDir, "skill.json"),
    JSON.stringify(
      {
        owner,
        type: "skill",
        name,
        version,
      },
      null,
      2,
    ) + "\n",
  );
  const settingsPath = path.join(tempPath, "axm.json");
  const settings = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
  settings.skills = { ...settings.skills, [name]: "workspace" };
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
};

/** Create an authored pack with a pack.json manifest. */
const createManagedPack = async (
  tempPath: string,
  owner: string,
  name: string,
  manifest: {
    version: string;
    dependencies: Record<string, string>;
  },
) => {
  const createResult = await runCli(["packs", "new", name, "--owner", owner], {
    cwd: tempPath,
  });
  expect(createResult.exitCode, createResult.stderr).toBe(0);

  const packDir = path.join(tempPath, "packs", name);
  fs.writeFileSync(
    path.join(packDir, "pack.json"),
    JSON.stringify(
      {
        owner,
        type: "pack",
        name,
        ...manifest,
      },
      null,
      2,
    ) + "\n",
  );
  refreshAuthoredWorkspacePackState(tempPath, owner, name);
};

describe("axm packs publish", () => {
  describe("--include-dependencies", () => {
    it("publishes dependencies and pack", async () => {
      const temp = createTempDir();
      const registryDir = createTempDir("axm-registry-");
      try {
        const owner = "@test";

        await setupWorkspace(temp.path, registryDir.path, owner);

        // Create dependency skills locally
        createManagedSkill(temp.path, owner, "dep-skill-a", "1.0.0");
        createManagedSkill(temp.path, owner, "dep-skill-b", "2.0.0");

        // Create the pack with dependencies referencing those skills
        await createManagedPack(temp.path, owner, "my-pack", {
          version: "1.0.0",
          dependencies: {
            [`${owner}/skills/dep-skill-a`]: "^1.0.0",
            [`${owner}/skills/dep-skill-b`]: "^2.0.0",
          },
        });

        // Publish with --include-dependencies
        const result = await runCli(
          ["packs", "publish", `${owner}/packs/my-pack`, "--include-dependencies"],
          { cwd: temp.path, env: { AXM_TOKEN: "e2e-test-token" } },
        );
        expect(result.exitCode).toBe(0);

        // Verify dependency skills were published to registry
        const depAIndex = path.join(
          registryDir.path,
          "extensions",
          owner,
          "skills",
          "dep-skill-a",
          "index.json",
        );
        const depBIndex = path.join(
          registryDir.path,
          "extensions",
          owner,
          "skills",
          "dep-skill-b",
          "index.json",
        );
        expect(fs.existsSync(depAIndex)).toBe(true);
        expect(fs.existsSync(depBIndex)).toBe(true);

        const depAMeta = JSON.parse(fs.readFileSync(depAIndex, "utf-8"));
        expect(depAMeta.versions[0].version).toBe("1.0.0");

        const depBMeta = JSON.parse(fs.readFileSync(depBIndex, "utf-8"));
        expect(depBMeta.versions[0].version).toBe("2.0.0");

        // Verify pack was published to registry
        const packIndex = path.join(
          registryDir.path,
          "extensions",
          owner,
          "packs",
          "my-pack",
          "index.json",
        );
        expect(fs.existsSync(packIndex)).toBe(true);

        const packMeta = JSON.parse(fs.readFileSync(packIndex, "utf-8"));
        expect(packMeta.versions[0].version).toBe("1.0.0");
      } finally {
        temp.cleanup();
        registryDir.cleanup();
      }
    });
  });

  describe("without --include-dependencies", () => {
    it("blocks a pack when omitted dependencies are unavailable", async () => {
      const temp = createTempDir();
      const registryDir = createTempDir("axm-registry-");
      try {
        const owner = "@test";

        await setupWorkspace(temp.path, registryDir.path, owner);

        // Create dependency skill locally (should NOT be published)
        createManagedSkill(temp.path, owner, "ignored-dep", "1.0.0");

        // Create the pack referencing the dependency
        await createManagedPack(temp.path, owner, "solo-pack", {
          version: "1.0.0",
          dependencies: {
            [`${owner}/skills/ignored-dep`]: "^1.0.0",
          },
        });

        // Publish WITHOUT --include-dependencies
        const result = await runCli(["packs", "publish", `${owner}/packs/solo-pack`], {
          cwd: temp.path,
          env: { AXM_TOKEN: "e2e-test-token" },
        });
        expect(result.exitCode).toBe(9);

        // The invalid prospective graph must produce zero writes.
        const packIndex = path.join(
          registryDir.path,
          "extensions",
          owner,
          "packs",
          "solo-pack",
          "index.json",
        );
        expect(fs.existsSync(packIndex)).toBe(false);

        // Dependency skill should NOT be published
        const depIndex = path.join(
          registryDir.path,
          "extensions",
          owner,
          "skills",
          "ignored-dep",
          "index.json",
        );
        expect(fs.existsSync(depIndex)).toBe(false);
      } finally {
        temp.cleanup();
        registryDir.cleanup();
      }
    });
  });
});
