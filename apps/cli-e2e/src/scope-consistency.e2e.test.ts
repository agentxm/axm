import { pathToFileURL } from "node:url";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { registryFixturePath } from "./test-support/retained-paths.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { snapshotTree } from "@agentxm/test-support";

import { runCli } from "./utils.js";
import { refreshAuthoredWorkspacePackState } from "./e2e/workspace-pack-state.js";
import {
  initRegistryWorkspace,
  type RegistryWorkspaceOptions,
} from "./test-support/registry-workspace.js";

export const executionBinding = {
  requirements: ["cli/installed-state-stays-in-selected-scope"],
  boundary: "process",
  rationale:
    "Runs Pack install, show, lint and unpack in a populated user workspace and verifies that the populated project workspace and native projections remain byte-identical.",
} as const;

const OWNER = "@test";
const PACK = "scope-pack";
const SKILL = "scope-review";

// Fixture releases are published moments before a Pack install selects its
// members by range, which the minimum release age would otherwise hold.
const registryWorkspace = (
  registryPath: string,
  options: Pick<RegistryWorkspaceOptions, "path" | "scope" | "agents" | "env">,
) =>
  initRegistryWorkspace({
    ...options,
    location: `file://${registryPath}`,
    owner: OWNER,
    minimumReleaseAge: "0s",
  });

describe("installed-state scope consistency", () => {
  it("keeps lint and pack show/unpack isolated to user scope", async () => {
    const author = createTempDir("axm-scope-author-");
    const consumer = createTempDir("axm-scope-consumer-");
    const userHome = createTempDir("axm-scope-user-");
    const registry = createTempDir("axm-scope-registry-");
    const env = { AXM_USER_HOME: userHome.path, HOME: userHome.path };

    try {
      await registryWorkspace(registry.path, { path: author.path, env: {} });

      const created = await runCli(["packs", "new", PACK, "--owner", OWNER], {
        cwd: author.path,
      });
      expect(created.exitCode, `${created.stderr}\n${created.stdout}`).toBe(0);

      const skillCreated = await runCli(["skills", "new", SKILL, "--owner", OWNER], {
        cwd: author.path,
      });
      expect(skillCreated.exitCode, `${skillCreated.stderr}\n${skillCreated.stdout}`).toBe(0);
      const skillRoot = path.join(author.path, "skills", SKILL);
      const skillManifestPath = path.join(skillRoot, "skill.json");
      const skillManifest = JSON.parse(fs.readFileSync(skillManifestPath, "utf-8"));
      fs.writeFileSync(
        skillManifestPath,
        `${JSON.stringify(
          {
            ...skillManifest,
            standalone: false,
            recommendedPacks: [`${OWNER}/packs/${PACK}`],
          },
          null,
          2,
        )}\n`,
      );
      const skillPublished = await runCli(["skills", "publish", `${OWNER}/skills/${SKILL}`], {
        cwd: author.path,
        env: { AXM_TOKEN: "e2e-test-token" },
      });
      expect(skillPublished.exitCode, `${skillPublished.stderr}\n${skillPublished.stdout}`).toBe(0);

      const packManifestPath = path.join(author.path, "packs", PACK, "pack.json");
      const packManifest = JSON.parse(fs.readFileSync(packManifestPath, "utf-8"));
      fs.writeFileSync(
        packManifestPath,
        `${JSON.stringify(
          {
            ...packManifest,
            dependencies: {
              [`${OWNER}/skills/${SKILL}`]: "*",
            },
          },
          null,
          2,
        )}\n`,
      );
      refreshAuthoredWorkspacePackState(author.path, OWNER, PACK);
      const published = await runCli(["packs", "publish", `${OWNER}/packs/${PACK}`], {
        cwd: author.path,
        env: { AXM_TOKEN: "e2e-test-token" },
      });
      expect(published.exitCode, `${published.stderr}\n${published.stdout}`).toBe(0);
      await registryWorkspace(registry.path, { path: consumer.path, env });
      const projectInstalled = await runCli(["packs", "install", `${OWNER}/packs/${PACK}`], {
        cwd: consumer.path,
        env,
      });
      expect(
        projectInstalled.exitCode,
        `${projectInstalled.stderr}\n${projectInstalled.stdout}`,
      ).toBe(0);
      const projectSnapshot = snapshotTree(consumer.path);

      const { settingsPath: userSettingsPath } = await registryWorkspace(registry.path, {
        path: consumer.path,
        scope: "user",
        agents: ["cursor"],
        env,
      });

      const installed = await runCli(
        ["packs", "install", `${OWNER}/packs/${PACK}`, "--scope", "user"],
        { cwd: consumer.path, env },
      );
      expect(installed.exitCode, `${installed.stderr}\n${installed.stdout}`).toBe(0);
      const userSkill = path.join(
        userHome.path,
        ".axm",
        "workspace",
        registryFixturePath(pathToFileURL(registry.path).href, OWNER),
        "skills",
        SKILL,
        "src",
        "SKILL.md",
      );
      expect(fs.existsSync(userSkill)).toBe(true);

      const shown = await runCli(["packs", "show", PACK, "--scope", "user", "--json"], {
        cwd: consumer.path,
        env,
      });
      expect(shown.exitCode, `${shown.stderr}\n${shown.stdout}`).toBe(0);
      expect(JSON.parse(shown.stdout)).toMatchObject({
        ok: true,
        result: {
          items: [
            {
              identity: { scope: "user", type: "pack", name: PACK, fqn: `${OWNER}/packs/${PACK}` },
            },
          ],
        },
      });

      const linted = await runCli(["lint", "--scope", "user", "--json"], {
        cwd: consumer.path,
        env,
      });
      expect(linted.exitCode, `${linted.stderr}\n${linted.stdout}`).toBe(0);
      expect(snapshotTree(consumer.path)).toEqual(projectSnapshot);

      const unpacked = await runCli(["packs", "unpack", PACK, "--scope", "user", "--json"], {
        cwd: consumer.path,
        env,
      });
      expect(unpacked.exitCode, `${unpacked.stderr}\n${unpacked.stdout}`).toBe(0);
      expect(snapshotTree(consumer.path)).toEqual(projectSnapshot);

      const userSettings = JSON.parse(fs.readFileSync(userSettingsPath, "utf-8"));
      expect(userSettings.packs ?? {}).not.toHaveProperty(PACK);
      expect(fs.existsSync(userSkill)).toBe(true);
    } finally {
      author.cleanup();
      consumer.cleanup();
      userHome.cleanup();
      registry.cleanup();
    }
  });
});
