/**
 * E2E tests for the `axm packs` command group.
 *
 * Tests: packs new, add, install over workspace authority, list, and
 * pack-contributed rules sharing one region across publish, install, sync,
 * and uninstall.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli } from "../../utils.js";
import { refreshAuthoredWorkspacePackState } from "../../e2e/workspace-pack-state.js";
import { initRegistryWorkspace, publishExtension } from "../../test-support/registry-workspace.js";
import { boundPackage, readLockfile } from "../../test-support/lockfile.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Initialize a workspace with a registry source and owner, then install a
 * skill from the local fixture so we have a registry-sourced skill to work with.
 *
 * Returns the temp dir, registry dir, and helpers for reading settings/lockfile.
 */
function setupWorkspaceWithRegistry() {
  const temp = createTempDir();
  const registryDir = createTempDir("axm-registry-");

  const settingsPath = path.join(temp.path, "axm.json");
  const lockPath = path.join(temp.path, "axm.lock");

  const readSettings = () => JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
  const readLock = () => readLockfile(lockPath);

  const cleanup = () => {
    temp.cleanup();
    registryDir.cleanup();
  };

  return { temp, registryDir, settingsPath, lockPath, readSettings, readLock, cleanup };
}

/**
 * Set up a workspace whose sources resolve against the fixture Registry.
 *
 * Every release in the fixture Registry is published moments before it is
 * installed, and a Pack install holds each member it selects by range until
 * the minimum release age passes, so these workspaces declare no window.
 */
const initWorkspace = (
  cwd: string,
  registryPath: string,
  owner = "@test",
  agents?: ReadonlyArray<string>,
) =>
  initRegistryWorkspace({
    path: cwd,
    location: `file://${registryPath}`,
    owner,
    minimumReleaseAge: "0s",
    ...(agents === undefined ? {} : { agents }),
  });

const publishRegistrySkill = (registryPath: string, name: string) =>
  publishExtension({
    registryLocation: `file://${registryPath}`,
    owner: "@test",
    plural: "skills",
    name,
  });

async function publishRegistryPack(
  registryPath: string,
  name: string,
  dependencies: Readonly<Record<string, string>>,
) {
  const workspace = createTempDir();

  try {
    await initWorkspace(workspace.path, registryPath);

    const created = await runCli(["packs", "new", name], {
      cwd: workspace.path,
    });
    expect(created.exitCode, created.stdout + created.stderr).toBe(0);
    updatePackManifest(workspace.path, name, { version: "0.0.1", dependencies });

    const published = await runCli(["packs", "publish", `@test/packs/${name}`, "--json"], {
      cwd: workspace.path,
      env: { AXM_TOKEN: "e2e-test-token" },
    });
    expect(published.exitCode, published.stdout + published.stderr).toBe(0);
  } finally {
    workspace.cleanup();
  }
}

function updatePackManifest(
  workspaceRoot: string,
  packName: string,
  args: {
    version: string;
    dependencies: Readonly<Record<string, string>>;
  },
) {
  const manifestPath = path.join(workspaceRoot, "packs", packName, "pack.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  manifest.version = args.version;
  manifest.dependencies = args.dependencies;
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  refreshAuthoredWorkspacePackState(workspaceRoot, "@test", packName);
}

// ---------------------------------------------------------------------------
// 9.1: packs new
// ---------------------------------------------------------------------------

describe("axm packs new", () => {
  it("scaffolds a pack with manifest and registers in settings", async () => {
    const { temp, registryDir, readSettings, cleanup } = setupWorkspaceWithRegistry();
    try {
      await initWorkspace(temp.path, registryDir.path);

      const result = await runCli(["packs", "new", "frontend-tools"], {
        cwd: temp.path,
      });

      expect(result.exitCode).toBe(0);

      // Verify manifest created
      const manifestPath = path.join(temp.path, "packs", "frontend-tools", "pack.json");
      expect(fs.existsSync(manifestPath)).toBe(true);

      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
      expect(manifest.owner).toBe("@test");
      expect(manifest.type).toBe("pack");
      expect(manifest.name).toBe("frontend-tools");
      expect(manifest.version).toBe("0.0.1");
      expect(manifest.dependencies).toEqual({});

      // Verify settings entry
      const settings = readSettings();
      expect(settings.packs).toBeDefined();
      expect(settings.packs["frontend-tools"]).toBeDefined();
    } finally {
      cleanup();
    }
  });

  it("treats authored pack edits as authoritative during reinstall", async () => {
    const { temp, registryDir, cleanup } = setupWorkspaceWithRegistry();
    try {
      await initWorkspace(temp.path, registryDir.path);
      const create = await runCli(["packs", "new", "drifted-pack"], {
        cwd: temp.path,
      });
      expect(create.exitCode, create.stderr).toBe(0);

      const manifestPath = path.join(temp.path, "packs", "drifted-pack", "pack.json");
      const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
      fs.writeFileSync(
        manifestPath,
        `${JSON.stringify({ ...manifest, description: "Unreviewed change" }, null, 2)}\n`,
      );

      const install = await runCli(["update", "--reinstall"], { cwd: temp.path });

      expect(install.exitCode, install.stdout + install.stderr).toBe(0);
      expect(JSON.parse(fs.readFileSync(manifestPath, "utf8")).description).toBe(
        "Unreviewed change",
      );
    } finally {
      cleanup();
    }
  });
});

// ---------------------------------------------------------------------------
// 9.2: packs add
// ---------------------------------------------------------------------------

describe("axm packs add", () => {
  it("records Pack membership in the manifest and only external resolutions in the lockfile", async () => {
    const { temp, registryDir, readLock, cleanup } = setupWorkspaceWithRegistry();
    try {
      await initWorkspace(temp.path, registryDir.path);
      await publishRegistrySkill(registryDir.path, "registry-member");
      const registrySkill = await runCli(["skills", "install", "@test/skills/registry-member"], {
        cwd: temp.path,
      });
      expect(registrySkill.exitCode, registrySkill.stderr).toBe(0);

      const workspaceSkill = await runCli(
        ["skills", "new", "workspace-member", "--owner", "@test"],
        { cwd: temp.path },
      );
      expect(workspaceSkill.exitCode, workspaceSkill.stderr).toBe(0);
      const pack = await runCli(["packs", "new", "mixed-pack"], {
        cwd: temp.path,
      });
      expect(pack.exitCode, pack.stderr).toBe(0);

      const addWorkspace = await runCli(
        ["packs", "add", "mixed-pack", "@test/skills/workspace-member"],
        { cwd: temp.path },
      );
      expect(addWorkspace.exitCode, addWorkspace.stderr).toBe(0);

      const addRegistry = await runCli(
        ["packs", "add", "mixed-pack", "@test/skills/registry-member"],
        { cwd: temp.path },
      );
      expect(addRegistry.exitCode, addRegistry.stderr).toBe(0);

      const manifest = JSON.parse(
        fs.readFileSync(path.join(temp.path, "packs", "mixed-pack", "pack.json"), "utf8"),
      );
      expect(manifest.dependencies).toEqual({
        "@test/skills/registry-member": ">=0.0.1",
        "@test/skills/workspace-member": ">=0.0.1",
      });
      const lock = readLock();
      expect(lock.packs?.["mixed-pack"]).toBeUndefined();
      expect(lock.skills?.["workspace-member"]).toBeUndefined();
      expect(boundPackage(lock, "skills", "registry-member")).toMatchObject({
        source: { registry: expect.any(String) },
        version: "0.0.1",
        publisher: expect.stringMatching(/^hbnd_/),
        archive: expect.stringMatching(/^sha512-/),
      });
    } finally {
      cleanup();
    }
  });
});

// ---------------------------------------------------------------------------
// 9.3: packs install and list
// ---------------------------------------------------------------------------

describe("axm packs install", () => {
  it("C-19: hard-blocks a Registry reinstall over a workspace-owned pack without writes", async () => {
    const { temp, registryDir, settingsPath, lockPath, cleanup } = setupWorkspaceWithRegistry();
    const packName = "workspace-authority-pack";
    try {
      await publishRegistryPack(registryDir.path, packName, {});
      await initWorkspace(temp.path, registryDir.path);
      const created = await runCli(["packs", "new", packName], { cwd: temp.path });
      expect(created.exitCode, created.stdout + created.stderr).toBe(0);

      const manifestPath = path.join(temp.path, "packs", packName, "pack.json");
      const before = {
        settings: fs.readFileSync(settingsPath, "utf8"),
        lock: fs.readFileSync(lockPath, "utf8"),
        manifest: fs.readFileSync(manifestPath, "utf8"),
      };

      const blocked = await runCli(["packs", "install", `@test/packs/${packName}`, "--json"], {
        cwd: temp.path,
      });
      expect(blocked.exitCode, blocked.stdout + blocked.stderr).toBe(6);
      expect(JSON.parse(blocked.stdout)).toMatchObject({
        ok: false,
        outcome: "blocked",
        result: {
          blocking: expect.objectContaining({
            detail: expect.stringContaining("workspace-sourced pack"),
          }),
          counts: expect.objectContaining({ committed: 0, blocked: 1 }),
        },
      });
      expect(fs.readFileSync(settingsPath, "utf8")).toBe(before.settings);
      expect(fs.readFileSync(lockPath, "utf8")).toBe(before.lock);
      expect(fs.readFileSync(manifestPath, "utf8")).toBe(before.manifest);
    } finally {
      cleanup();
    }
  });

  it("retains a compatible workspace-owned member while installing its Registry pack", async () => {
    const { temp, registryDir, readSettings, readLock, cleanup } = setupWorkspaceWithRegistry();
    const skillName = "workspace-retained-member";
    const packName = "workspace-compatible-pack";
    try {
      await publishRegistrySkill(registryDir.path, skillName);
      await publishRegistryPack(registryDir.path, packName, {
        [`@test/skills/${skillName}`]: "0.0.1",
      });
      await initWorkspace(temp.path, registryDir.path);
      const created = await runCli(["skills", "new", skillName, "--owner", "@test"], {
        cwd: temp.path,
      });
      expect(created.exitCode, created.stdout + created.stderr).toBe(0);
      const canonical = path.join(temp.path, "skills", skillName);
      const beforeManifest = fs.readFileSync(path.join(canonical, "skill.json"), "utf8");
      const beforeSkill = fs.readFileSync(path.join(canonical, "src", "SKILL.md"), "utf8");

      const installed = await runCli(["packs", "install", `@test/packs/${packName}`, "--json"], {
        cwd: temp.path,
      });
      expect(installed.exitCode, installed.stdout + installed.stderr).toBe(0);
      expect(JSON.parse(installed.stdout)).toMatchObject({ ok: true, outcome: "applied" });
      expect(readSettings().skills?.[skillName]).toBe("workspace");
      expect(readLock().skills?.[skillName]).toBeUndefined();
      expect(boundPackage(readLock(), "packs", packName)).toMatchObject({
        source: { registry: expect.any(String) },
        version: "0.0.1",
      });
      expect(fs.readFileSync(path.join(canonical, "skill.json"), "utf8")).toBe(beforeManifest);
      expect(fs.readFileSync(path.join(canonical, "src", "SKILL.md"), "utf8")).toBe(beforeSkill);

      const listed = await runCli(["packs", "list"], { cwd: temp.path });
      expect(listed.exitCode, listed.stdout + listed.stderr).toBe(0);
      expect(listed.stdout + listed.stderr).toContain(packName);
    } finally {
      cleanup();
    }
  });
});

// ---------------------------------------------------------------------------
// Pack-contributed rules share one managed Rules region
// ---------------------------------------------------------------------------

describe("pack-contributed rules", () => {
  const RULES = ["alpha", "beta", "gamma"] as const;
  type RuleName = (typeof RULES)[number];

  const outcomeOf = (stdout: string): unknown => JSON.parse(stdout).outcome;

  /** The exact instruction file AXM writes for the given contributing rules. */
  const expectedInstructions = (members: ReadonlyArray<RuleName>) =>
    `<!-- axm:rules -->\n${members
      .map((name) => `# ${name}\n\nRule ${name} body.\n`)
      .join("\n")}<!-- /axm:rules -->\n`;

  it("composes, preserves, repairs, and withdraws one Rules region across two packs", async () => {
    const author = createTempDir();
    const consumer = createTempDir();
    const registryDir = createTempDir("axm-registry-");
    const instructionsPath = path.join(consumer.path, "AGENTS.md");
    const lockPath = path.join(consumer.path, "axm.lock");
    const readInstructions = () => fs.readFileSync(instructionsPath, "utf-8");

    const sync = async (args: ReadonlyArray<string>) => {
      const result = await runCli(["sync", ...args, "--json"], { cwd: consumer.path });
      expect(result.exitCode, result.stdout + result.stderr).toBe(0);
      return outcomeOf(result.stdout);
    };

    try {
      for (const workspace of [author, consumer]) {
        const { settingsPath, settings } = await initWorkspace(workspace.path, registryDir.path);
        settings["instructionFiles"] = { fileName: "AGENTS.md", gitignoreAliases: false };
        fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
      }

      for (const name of RULES) {
        const created = await runCli(["rules", "new", name, "--owner", "@test"], {
          cwd: author.path,
        });
        expect(created.exitCode, created.stdout + created.stderr).toBe(0);
        fs.writeFileSync(
          path.join(author.path, "rules", name, "src", "RULE.md"),
          `# ${name}\n\nRule ${name} body.\n`,
        );
      }
      const rulesPublished = await runCli(["rules", "publish", "--json"], {
        cwd: author.path,
        env: { AXM_TOKEN: "e2e-test-token" },
      });
      expect(rulesPublished.exitCode, rulesPublished.stdout + rulesPublished.stderr).toBe(0);

      const packMembers = { "first-pack": ["alpha"], "second-pack": ["beta", "gamma"] } as const;
      for (const [pack, members] of Object.entries(packMembers)) {
        const created = await runCli(["packs", "new", pack], { cwd: author.path });
        expect(created.exitCode, created.stdout + created.stderr).toBe(0);
        for (const member of members) {
          const added = await runCli(["packs", "add", pack, `@test/rules/${member}`], {
            cwd: author.path,
          });
          expect(added.exitCode, added.stdout + added.stderr).toBe(0);
        }
        const published = await runCli(["packs", "publish", pack, "--json"], {
          cwd: author.path,
          env: { AXM_TOKEN: "e2e-test-token" },
        });
        expect(published.exitCode, published.stdout + published.stderr).toBe(0);
      }

      // A two-rule pack installs into a workspace already receiving a rule
      // from another pack; the region carries every contribution exactly once.
      for (const pack of Object.keys(packMembers)) {
        const installed = await runCli(["packs", "install", `@test/packs/${pack}`, "--json"], {
          cwd: consumer.path,
        });
        expect(installed.exitCode, installed.stdout + installed.stderr).toBe(0);
      }
      const composed = readInstructions();
      expect(composed).toBe(expectedInstructions(RULES));
      const acceptedLock = fs.readFileSync(lockPath, "utf-8");
      expect(await sync(["--preview"])).toBe("no-op");

      // A hand edit inside the region is not drift while its inputs are unchanged.
      const edited = composed.replace("Rule beta body.", "Rule beta body, reworded.");
      fs.writeFileSync(instructionsPath, edited);
      expect(await sync(["--preview"])).toBe("no-op");
      expect(await sync([])).toBe("no-op");
      expect(readInstructions()).toBe(edited);
      fs.writeFileSync(instructionsPath, composed);

      // An emptied instruction file and a stale recorded generation are drift:
      // preview reports work without writing, apply restores the exact region
      // and recorded state, and a rerun is a no-op.
      const corruptions = {
        "emptied instruction file": () => fs.writeFileSync(instructionsPath, ""),
        "stale recorded generation": () => {
          fs.writeFileSync(instructionsPath, edited);
          const stale = acceptedLock.replace(
            /gen = "sha256:[0-9a-f]{64}"/u,
            `gen = "sha256:${"0".repeat(64)}"`,
          );
          expect(stale).not.toBe(acceptedLock);
          fs.writeFileSync(lockPath, stale);
        },
      };
      for (const [corruption, corrupt] of Object.entries(corruptions)) {
        corrupt();
        const corruptedInstructions = readInstructions();
        const corruptedLock = fs.readFileSync(lockPath, "utf-8");
        expect(await sync(["--preview"]), corruption).toBe("previewed");
        expect(readInstructions(), corruption).toBe(corruptedInstructions);
        expect(fs.readFileSync(lockPath, "utf-8"), corruption).toBe(corruptedLock);
        expect(await sync([]), corruption).toBe("applied");
        expect(readInstructions(), corruption).toBe(composed);
        expect(fs.readFileSync(lockPath, "utf-8"), corruption).toBe(acceptedLock);
        expect(await sync(["--preview"]), corruption).toBe("no-op");
      }

      // A canonical file deleted beside its alias link is regenerated without
      // touching the link, matching the recovery from deleting both.
      const aliasPath = path.join(consumer.path, "CLAUDE.md");
      const aliasTarget = fs.readlinkSync(aliasPath);
      fs.rmSync(instructionsPath);
      expect(await sync(["--preview"])).toBe("previewed");
      expect(fs.existsSync(instructionsPath)).toBe(false);
      expect(fs.readFileSync(lockPath, "utf-8")).toBe(acceptedLock);
      expect(await sync([])).toBe("applied");
      expect(readInstructions()).toBe(composed);
      expect(fs.readFileSync(lockPath, "utf-8")).toBe(acceptedLock);
      expect(fs.readlinkSync(aliasPath)).toBe(aliasTarget);
      expect(await sync(["--preview"])).toBe("no-op");

      // A foreign dangling link at another agent's reader path is left alone.
      const foreignPath = path.join(consumer.path, "GEMINI.md");
      fs.symlinkSync("does-not-exist.md", foreignPath);
      expect(await sync(["--preview"])).toBe("no-op");
      expect(await sync([])).toBe("no-op");
      expect(fs.readlinkSync(foreignPath)).toBe("does-not-exist.md");
      fs.rmSync(foreignPath);

      // Removing one pack withdraws only its contributions.
      const uninstalled = await runCli(
        ["packs", "uninstall", "@test/packs/second-pack", "--json", "--non-interactive"],
        { cwd: consumer.path },
      );
      expect(uninstalled.exitCode, uninstalled.stdout + uninstalled.stderr).toBe(0);
      expect(readInstructions()).toBe(expectedInstructions(["alpha"]));
      expect(await sync(["--preview"])).toBe("no-op");
    } finally {
      author.cleanup();
      consumer.cleanup();
      registryDir.cleanup();
    }
  });
});
