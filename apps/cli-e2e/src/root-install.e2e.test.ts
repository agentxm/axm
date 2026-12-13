import { createTempDir } from "@agentxm/client-e2e-utils";
import { configuredRegistryFixturePath } from "./test-support/retained-paths.js";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { snapshotTree } from "@agentxm/test-support";
import {
  EXTENSION_TYPE_MATRIX,
  type ExtensionTypeMatrixRow,
  type MatrixExtensionType,
} from "./__generated__/extension-type-matrix.js";
import { comparableStderr, normalizeWorkspacePaths, runCli } from "./utils.js";
import { refreshAuthoredWorkspacePackState } from "./e2e/workspace-pack-state.js";
import { initRegistryWorkspace, publishExtension } from "./test-support/registry-workspace.js";
import { boundPackage, lockfilePath, readLockfile } from "./test-support/lockfile.js";

const OWNER = "@test";
const PUBLISH_ENV = { AXM_TOKEN: "e2e-test-token" };

/**
 * Binds this file's evidence to the requirement identities it executes at the
 * process boundary. The literal shape is read by the specification catalog;
 * cli-e2e deliberately has no code dependency on the specifications package.
 */
export const executionBinding = {
  requirements: [
    "cli/install/records-direct-intent",
    "cli/install/records-accepted-resolution",
    "cli/install/materializes-canonical-content",
    "cli/install/realizes-for-every-configured-agent",
    "cli/uninstall/removes-direct-route-and-recomputes-reachability",
    "cli/uninstall/preserves-unrelated-and-unowned-state",
  ],
  boundary: "process",
  rationale:
    "Runs the real CLI process against the built artifact, proving argv parsing, registry acquisition, exit codes, and on-disk workspace state that in-memory execution cannot observe.",
} as const;

type InstallSurface = ExtensionTypeMatrixRow["plural"];
type SettingsKey = Exclude<InstallSurface, "mcps"> | "mcpServers";

type Publisher = (registryPath: string, name: string) => Promise<void>;

interface PlanResultUnit {
  readonly id: string;
  readonly label: string;
  readonly state: string;
  readonly artifact?: {
    readonly path?: string;
    readonly targets?: ReadonlyArray<{ readonly path: string; readonly change: string }>;
  };
}

interface PlanResultCounts {
  readonly total: number;
  readonly planned: number;
  readonly ready: number;
  readonly committed: number;
  readonly unchanged: number;
  readonly failed: number;
  readonly rolledBack: number;
  readonly blocked: number;
  readonly skipped: number;
  readonly cancelled: number;
  readonly interrupted: number;
  readonly warnings: number;
}

interface PlanResult {
  readonly contract: string;
  readonly planName: string;
  readonly planDescription?: string;
  readonly candidateId?: string;
  readonly counts: PlanResultCounts;
  readonly units: ReadonlyArray<PlanResultUnit>;
  readonly footprint?: ReadonlyArray<{ readonly path: string; readonly change: string }>;
  readonly evaluatedAt?: string;
}

interface JsonCommandResult {
  readonly stdout: {
    readonly ok: boolean;
    readonly outcome: string;
    readonly mode: string;
    readonly result: PlanResult;
  };
  readonly stderr: string;
}

const settingsKeyForSurface = (surface: InstallSurface): SettingsKey =>
  surface === "mcps" ? "mcpServers" : surface;

const registryFqn = (surface: InstallSurface, name: string) => `${OWNER}/${surface}/${name}`;

const extensionDirForSurface = (workspacePath: string, surface: InstallSurface, name: string) =>
  configuredRegistryFixturePath(workspacePath, OWNER, surface, name);

const initWorkspace = (workspacePath: string, registryPath: string) =>
  initRegistryWorkspace({
    path: workspacePath,
    location: `file://${registryPath}`,
    owner: OWNER,
    minimumReleaseAge: "0s",
  });

const publishScaffolded =
  (plural: Exclude<InstallSurface, "mcps" | "packs">): Publisher =>
  (registryPath, name) =>
    publishExtension({
      registryLocation: `file://${registryPath}`,
      owner: OWNER,
      plural,
      name,
    });

const publishMcpServerToRegistry = async (registryPath: string, name: string) => {
  const version = "1.0.0";
  const extensionDir = path.join(registryPath, "extensions", OWNER, "mcps", name);
  const archiveWorkspace = createTempDir("axm-mcp-server-");

  try {
    fs.mkdirSync(extensionDir, { recursive: true });
    fs.writeFileSync(
      path.join(archiveWorkspace.path, "mcp.json"),
      JSON.stringify(
        {
          owner: OWNER,
          type: "mcp-server",
          name,
          version,
          server: {
            name: `io.agentxm.test/${name}`,
            description: `Test MCP server ${name}`,
            version,
            packages: [
              {
                registryType: "npm",
                identifier: `@test/${name}`,
                version,
                transport: { type: "stdio" },
              },
            ],
          },
        },
        null,
        2,
      ),
    );
    fs.writeFileSync(
      path.join(archiveWorkspace.path, "server.js"),
      `module.exports = { name: ${JSON.stringify(name)} };\n`,
    );

    execSync(
      `cd "${archiveWorkspace.path}" && zip -rq "${path.join(extensionDir, `${version}.zip`)}" .`,
    );
    fs.writeFileSync(
      path.join(extensionDir, "index.json"),
      JSON.stringify(
        {
          owner: OWNER,
          name,
          type: "mcp-server",
          publisherBindingId: "hbnd_test",
          archival: null,
          deprecation: null,
          versions: [
            {
              version,
              published: new Date("2026-01-01T00:00:00.000Z").toISOString(),
              integrity: `sha512-${createHash("sha512")
                .update(fs.readFileSync(path.join(extensionDir, `${version}.zip`)))
                .digest("base64")}`,
            },
          ],
        },
        null,
        2,
      ),
    );
  } finally {
    archiveWorkspace.cleanup();
  }
};

const publishPackToRegistry = async (
  registryPath: string,
  name: string,
  dependencies: Record<string, string>,
) => {
  const workspace = createTempDir();
  try {
    await initWorkspace(workspace.path, registryPath);

    const createResult = await runCli(["packs", "new", name, "--owner", OWNER], {
      cwd: workspace.path,
    });
    expect(createResult.exitCode).toBe(0);

    const manifestPath = path.join(workspace.path, "packs", name, "pack.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
    fs.writeFileSync(manifestPath, `${JSON.stringify({ ...manifest, dependencies }, null, 2)}\n`);
    refreshAuthoredWorkspacePackState(workspace.path, OWNER, name);

    const publishResult = await runCli(["packs", "publish", registryFqn("packs", name)], {
      cwd: workspace.path,
      env: PUBLISH_ENV,
    });
    expect(publishResult.exitCode).toBe(0);
  } finally {
    workspace.cleanup();
  }
};

const readSettings = (workspacePath: string) =>
  JSON.parse(fs.readFileSync(path.join(workspacePath, "axm.json"), "utf-8"));

const installedSkill = (workspacePath: string, name: string) => {
  const settings = readSettings(workspacePath).skills?.[name];
  expect(settings).toBeDefined();
  const lock = readLockfile(lockfilePath(workspacePath));
  const directory = extensionDirForSurface(workspacePath, "skills", name);
  expect(fs.existsSync(directory)).toBe(true);
  return {
    settings,
    binding: lock.skills?.[name],
    record: boundPackage(lock, "skills", name),
    files: snapshotTree(directory),
  };
};

/**
 * Facts every plan-result document guarantees regardless of command: the
 * state buckets partition the unit set and sum to the total, and units
 * arrive sorted by their stable id.
 */
const expectReconciledUnits = (result: PlanResult) => {
  const { counts, units } = result;
  const partitioned =
    counts.planned +
    counts.ready +
    counts.committed +
    counts.unchanged +
    counts.failed +
    counts.rolledBack +
    counts.blocked +
    counts.skipped +
    counts.cancelled +
    counts.interrupted;
  expect(partitioned).toBe(counts.total);
  expect(units).toHaveLength(counts.total);
  const ids = units.map((unit) => unit.id);
  expect(ids).toEqual([...ids].sort());
};

const runJsonCommand = async (
  workspacePath: string,
  command: ReadonlyArray<string>,
  extraArgs: ReadonlyArray<string> = [],
): Promise<JsonCommandResult> => {
  const result = await runCli([...command, ...extraArgs, "--json"], {
    cwd: workspacePath,
  });

  expect(result.exitCode, `stdout:\n${result.stdout}\n\nstderr:\n${result.stderr}`).toBe(0);
  const stdout: JsonCommandResult["stdout"] = JSON.parse(result.stdout);
  expect(stdout.ok).toBe(true);
  expect(stdout.result.contract).toBe("plan-result-v4");
  expectReconciledUnits(stdout.result);
  return {
    stdout,
    stderr: result.stderr,
  };
};

// Every leaf in the generated matrix needs a publisher for the Pack journey.
const PUBLISHERS: Record<Exclude<MatrixExtensionType, "pack">, Publisher> = {
  skill: publishScaffolded("skills"),
  subagent: publishScaffolded("subagents"),
  "mcp-server": publishMcpServerToRegistry,
  hook: publishScaffolded("hooks"),
  knowledge: publishScaffolded("knowledge"),
  rule: publishScaffolded("rules"),
};

// A release-age evaluation reports the wall-clock instant it was made; parity
// between two invocations is over every other field and whether both report one.
const comparableResult = ({ evaluatedAt, ...result }: PlanResult, workspacePath: string) =>
  normalizeWorkspacePaths({ ...result, evaluated: evaluatedAt !== undefined }, workspacePath);

const expectCleanWorkspace = async (workspacePath: string, context: string): Promise<void> => {
  const result = await runCli(["lint"], { cwd: workspacePath });
  expect(result.exitCode, `${context}: axm lint\n${result.stdout}${result.stderr}`).toBe(0);
};

describe("axm install", () => {
  it("moves every leaf type through one atomic pack graph", async () => {
    const registryDir = createTempDir("axm-registry-");
    const workspace = createTempDir();
    const leafRows = EXTENSION_TYPE_MATRIX.filter((row) => row.type !== "pack");
    const packName = "all-leaves";
    const memberName = (row: ExtensionTypeMatrixRow): string => `pack-${row.type}`;

    try {
      for (const row of leafRows) {
        await PUBLISHERS[row.type](registryDir.path, memberName(row));
      }
      await publishPackToRegistry(
        registryDir.path,
        packName,
        Object.fromEntries(leafRows.map((row) => [registryFqn(row.plural, memberName(row)), "*"])),
      );

      await initWorkspace(workspace.path, registryDir.path);
      const settingsPath = path.join(workspace.path, "axm.json");
      const initialSettings = readSettings(workspace.path);
      initialSettings.lint = {
        rules: {
          "workspace/agents-detected-declared": "off",
        },
      };
      fs.writeFileSync(settingsPath, JSON.stringify(initialSettings, null, 2));

      const installed = await runJsonCommand(
        workspace.path,
        ["packs", "install"],
        [registryFqn("packs", packName), "--accept-execution-changes"],
      );
      expect(installed.stdout.outcome).toBe("applied");
      const installedJson = JSON.stringify(installed.stdout.result);
      for (const row of leafRows) {
        expect(installedJson).toContain(memberName(row));
      }
      await expectCleanWorkspace(workspace.path, "all leaf members installed");

      const disabled = await runJsonCommand(workspace.path, ["packs", "disable", packName]);
      expect(disabled.stdout.outcome).toBe("applied");
      // Disable withdraws captured Hook registrations before a later sync may
      // retire the canonical code that those registrations previously used.
      await runJsonCommand(workspace.path, ["sync"]);
      for (const row of leafRows) {
        const canonical = extensionDirForSurface(workspace.path, row.plural, memberName(row));
        expect(fs.existsSync(canonical), `${row.type} exclusive canonical root retired`).toBe(
          false,
        );
      }
      await expectCleanWorkspace(workspace.path, "all leaf members disabled");

      const enabled = await runJsonCommand(
        workspace.path,
        ["packs", "enable", packName],
        ["--accept-execution-changes"],
      );
      expect(enabled.stdout.outcome).toBe("applied");
      for (const row of leafRows) {
        expect(
          fs.existsSync(extensionDirForSurface(workspace.path, row.plural, memberName(row))),
          `${row.type} canonical root reacquired`,
        ).toBe(true);
      }
      await expectCleanWorkspace(workspace.path, "all leaf members enabled");

      const unpacked = await runJsonCommand(workspace.path, ["packs", "unpack", packName]);
      expect(unpacked.stdout.outcome).toBe("applied");
      const finalSettings = readSettings(workspace.path);
      expect(finalSettings.packs?.[packName]).toBeUndefined();
      for (const row of leafRows) {
        expect(finalSettings[settingsKeyForSurface(row.plural)]?.[memberName(row)]).toBeDefined();
      }
      await expectCleanWorkspace(workspace.path, "all leaf members unpacked");

      const reinstalled = await runJsonCommand(workspace.path, [
        "packs",
        "install",
        `@test/packs/${packName}`,
      ]);
      expect(reinstalled.stdout.outcome).toBe("applied");
      for (const row of leafRows) {
        const removedDirect = await runJsonCommand(workspace.path, [
          "uninstall",
          registryFqn(row.plural, memberName(row)),
        ]);
        expect(removedDirect.stdout.outcome).toBe("applied");
        expect(
          fs.existsSync(extensionDirForSurface(workspace.path, row.plural, memberName(row))),
          `${row.type} canonical root retained by pack`,
        ).toBe(true);
      }
      await expectCleanWorkspace(workspace.path, "all leaf members pack-only");

      // Removing a Pack route retains native registrations. Explicitly withdraw
      // executable Hook registrations before asking to delete their package code.
      for (const row of leafRows.filter((member) => member.type === "hook")) {
        await runJsonCommand(workspace.path, ["hooks", "disable", memberName(row)]);
      }
      const unownedDirectory = path.join(workspace.path, ".claude/skills/hand-written");
      fs.mkdirSync(unownedDirectory, { recursive: true });
      fs.writeFileSync(path.join(unownedDirectory, "SKILL.md"), "# Hand written\n");
      fs.writeFileSync(path.join(workspace.path, "NOTES.md"), "unrelated project file\n");
      const uninstalled = await runJsonCommand(workspace.path, ["packs", "uninstall", packName]);
      expect(uninstalled.stdout.outcome).toBe("applied");
      for (const row of leafRows) {
        expect(
          fs.existsSync(extensionDirForSurface(workspace.path, row.plural, memberName(row))),
          `${row.type} exclusive canonical root removed`,
        ).toBe(false);
      }
      for (const row of leafRows.filter((member) => member.type === "mcp-server")) {
        expect(
          JSON.parse(fs.readFileSync(path.join(workspace.path, ".mcp.json"), "utf8")),
        ).toHaveProperty(`mcpServers.${memberName(row)}`);
      }
      expect(fs.readFileSync(path.join(unownedDirectory, "SKILL.md"), "utf8")).toBe(
        "# Hand written\n",
      );
      expect(fs.readFileSync(path.join(workspace.path, "NOTES.md"), "utf8")).toBe(
        "unrelated project file\n",
      );
      fs.rmSync(unownedDirectory, { recursive: true });
      fs.rmSync(path.join(workspace.path, "NOTES.md"));
      await expectCleanWorkspace(workspace.path, "all leaf members uninstalled");
    } finally {
      registryDir.cleanup();
      workspace.cleanup();
    }
  }, 300_000);

  it("matches skills install output and workspace state for a registry Skill", async () => {
    const name = "root-skill";
    const registryDir = createTempDir("axm-registry-");
    const rootWorkspace = createTempDir();
    const surfaceWorkspace = createTempDir();

    try {
      await PUBLISHERS.skill(registryDir.path, name);

      await initWorkspace(rootWorkspace.path, registryDir.path);
      await initWorkspace(surfaceWorkspace.path, registryDir.path);

      const fqn = registryFqn("skills", name);

      const rootResult = await runJsonCommand(rootWorkspace.path, ["install"], [fqn]);
      const surfaceResult = await runJsonCommand(
        surfaceWorkspace.path,
        ["skills", "install"],
        [fqn],
      );

      expect(rootResult.stdout.result.candidateId).toMatch(/^[0-9a-f]{64}$/);
      // Candidate id and footprint compare too: identity is content-addressed
      // relative to the workspace base, and every mutating surface runs
      // under the operation lifecycle that records the footprint.
      expect(comparableResult(rootResult.stdout.result, rootWorkspace.path)).toEqual(
        comparableResult(surfaceResult.stdout.result, surfaceWorkspace.path),
      );
      expect(comparableStderr(rootResult.stderr)).toEqual(comparableStderr(surfaceResult.stderr));

      const rootFootprint = (rootResult.stdout.result.footprint ?? []).map(
        (entry) => `${entry.change} ${entry.path}`,
      );
      expect(rootFootprint).toContain("modified axm.json");
      expect(rootFootprint).toContain("modified axm.lock");
      expect(rootFootprint).toContain(
        `created ${path
          .relative(rootWorkspace.path, extensionDirForSurface(rootWorkspace.path, "skills", name))
          .split(path.sep)
          .join("/")}`,
      );

      expect(installedSkill(rootWorkspace.path, name)).toEqual(
        installedSkill(surfaceWorkspace.path, name),
      );
    } finally {
      registryDir.cleanup();
      rootWorkspace.cleanup();
      surfaceWorkspace.cleanup();
    }
  });

  it("installs only the exact source-qualified registry skill", async () => {
    const registryDir = createTempDir("axm-registry-");
    const workspace = createTempDir();
    const target = "qualified-target";
    const other = "qualified-other";

    try {
      await PUBLISHERS.skill(registryDir.path, target);
      await PUBLISHERS.skill(registryDir.path, other);
      await initWorkspace(workspace.path, registryDir.path);

      const result = await runJsonCommand(
        workspace.path,
        ["install"],
        [`test:${registryFqn("skills", target)}`],
      );

      expect(result.stdout.outcome).toBe("applied");
      expect(installedSkill(workspace.path, target).binding?.name).toBe(
        registryFqn("skills", target),
      );
      expect(readSettings(workspace.path).skills?.[other]).toBeUndefined();
      expect(fs.existsSync(extensionDirForSurface(workspace.path, "skills", other))).toBe(false);
    } finally {
      registryDir.cleanup();
      workspace.cleanup();
    }
  });

  it("migrates a deprecated skill through the local Registry", async () => {
    const registryDir = createTempDir("axm-registry-");
    const workspace = createTempDir();
    const source = registryFqn("skills", "old-review");
    const replacement = registryFqn("skills", "new-review");

    try {
      await PUBLISHERS.skill(registryDir.path, "old-review");
      await PUBLISHERS.skill(registryDir.path, "new-review");
      await initWorkspace(workspace.path, registryDir.path);

      const installed = await runJsonCommand(workspace.path, ["install"], [source]);
      expect(installed.stdout.outcome).toBe("applied");

      const indexPath = path.join(
        registryDir.path,
        "extensions",
        "@test",
        "skills",
        "old-review",
        "index.json",
      );
      const index = fs.readFileSync(indexPath, "utf8");
      expect(index).toContain('"deprecation":null');
      fs.writeFileSync(
        indexPath,
        index.replace(
          '"deprecation":null',
          `"deprecation": ${JSON.stringify({
            deprecatedAt: "2026-09-25T00:00:00.000Z",
            reason: "superseded",
            replacement: { status: "available", fqn: replacement },
          })}`,
        ),
      );

      const migrated = await runJsonCommand(workspace.path, ["migrate"], [source]);
      expect(migrated.stdout.outcome).toBe("applied");
      expect(readSettings(workspace.path).skills?.["old-review"]).toBeUndefined();
      expect(readSettings(workspace.path).skills?.["new-review"]).toBe(`test:${replacement}`);
      expect(fs.existsSync(extensionDirForSurface(workspace.path, "skills", "old-review"))).toBe(
        false,
      );
      expect(fs.existsSync(extensionDirForSurface(workspace.path, "skills", "new-review"))).toBe(
        true,
      );
    } finally {
      registryDir.cleanup();
      workspace.cleanup();
    }
  });

  it("updates existing Claude Code MCP config without a workspace backup", async () => {
    const registryDir = createTempDir("axm-registry-");
    const workspace = createTempDir();

    try {
      await publishMcpServerToRegistry(registryDir.path, "context");
      await initWorkspace(workspace.path, registryDir.path);

      const mcpConfigPath = path.join(workspace.path, ".mcp.json");
      fs.writeFileSync(
        mcpConfigPath,
        JSON.stringify({ mcpServers: { existing: { command: "echo" } } }, null, 2),
      );

      const result = await runJsonCommand(
        workspace.path,
        ["mcps", "install"],
        [registryFqn("mcps", "context"), "--accept-execution-changes"],
      );

      expect(result.stdout.outcome).toBe("applied");
      expect(fs.existsSync(`${mcpConfigPath}.bak`)).toBe(false);
      const mcpConfig = JSON.parse(fs.readFileSync(mcpConfigPath, "utf-8"));
      expect(mcpConfig.mcpServers.existing.command).toBe("echo");
      expect(Object.keys(mcpConfig.mcpServers).filter((key) => key !== "existing")).toHaveLength(1);
    } finally {
      registryDir.cleanup();
      workspace.cleanup();
    }
  });
});
