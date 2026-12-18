import { createTempDir } from "@agentxm/client-e2e-utils";
import { configuredRegistryFixturePath } from "./test-support/retained-paths.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { comparableStderr, normalizeWorkspacePaths, runCli } from "./utils.js";
import { initRegistryWorkspace, publishExtension } from "./test-support/registry-workspace.js";
import { lockfilePath, readLockfile as readLockDocument } from "./test-support/lockfile.js";

/**
 * Binds this file's evidence to the requirement identities it executes at the
 * process boundary. The literal shape is read by the specification catalog;
 * cli-e2e deliberately has no code dependency on the specifications package.
 */
export const executionBinding = {
  requirements: [
    "cli/uninstall/removes-direct-route-and-recomputes-reachability",
    "cli/uninstall/is-idempotent",
    "cli/operation-proposals-survive-settlement",
    "cli/uninstall/retires-a-desired-pack-whose-package-is-unreadable",
    "cli/uninstall/rejects-versioned-root-targets",
  ],
  boundary: "process",
  rationale:
    "Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.",
} as const;

const OWNER = "@test";

type UninstallSurface = "skills" | "packs";

interface JsonCommandResult {
  readonly exitCode: number;
  /** Parity-comparable machine document: invocation-specific fields removed. */
  readonly stdout: unknown;
  /** The raw `result` payload for direct document assertions. */
  readonly result: Readonly<Record<string, unknown>>;
  readonly stderr: string;
}

const registryFqn = (surface: UninstallSurface, name: string) => `${OWNER}/${surface}/${name}`;

const extensionDirForSurface = (workspacePath: string, surface: UninstallSurface, name: string) =>
  configuredRegistryFixturePath(workspacePath, OWNER, surface, name);

const renderedSkillDir = (workspacePath: string, name: string) =>
  path.join(workspacePath, ".claude", "skills", name);

const initWorkspace = (workspacePath: string, registryPath: string) =>
  initRegistryWorkspace({
    path: workspacePath,
    location: `file://${registryPath}`,
    owner: OWNER,
    // Fixture releases are published moments before a Pack install selects its
    // members by range, which the minimum release age would otherwise hold.
    minimumReleaseAge: "0s",
  });

const publishToRegistry = (registryPath: string, plural: UninstallSurface, name: string) =>
  publishExtension({
    registryLocation: `file://${registryPath}`,
    owner: OWNER,
    plural,
    name,
  });

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const readSettings = (workspacePath: string): unknown =>
  JSON.parse(fs.readFileSync(path.join(workspacePath, "axm.json"), "utf-8"));

const readLockfile = (workspacePath: string) => readLockDocument(lockfilePath(workspacePath));

const runJsonCommand = async (
  workspacePath: string,
  args: ReadonlyArray<string>,
): Promise<JsonCommandResult> => {
  const result = await runCli([...args, "--json"], { cwd: workspacePath });
  const document: unknown = JSON.parse(result.stdout);
  if (!isRecord(document) || !isRecord(document["result"])) {
    throw new Error(`Machine document has no result payload: ${result.stdout}`);
  }
  // Only the selected command differs between the two routes.
  const { command: _command, ...output } = document;
  return {
    exitCode: result.exitCode,
    stdout: normalizeWorkspacePaths(output, workspacePath),
    result: document["result"],
    stderr: result.stderr,
  };
};

const installRegistryExtension = async (
  workspacePath: string,
  surface: UninstallSurface,
  source: string,
) => {
  const result = await runCli([surface, "install", source], { cwd: workspacePath });
  expect(result.exitCode, `stdout:\n${result.stdout}\n\nstderr:\n${result.stderr}`).toBe(0);
};

const expectAppliedUninstallDocument = (result: JsonCommandResult) => {
  expect(result.stdout).toMatchObject({ outcome: "applied", mode: "apply" });
  expect(result.result).toMatchObject({
    contract: "plan-result-v4",
    counts: {
      total: 1,
      committed: 1,
      failed: 0,
      blocked: 0,
      rolledBack: 0,
      cancelled: 0,
    },
    units: [expect.objectContaining({ state: "committed" })],
  });
  expect(result.result["candidateId"]).toMatch(/^[0-9a-f]{64}$/);
};

const expectUninstallFootprint = (result: JsonCommandResult) => {
  expect(result.result["footprint"]).toEqual(
    expect.arrayContaining([
      { path: "axm.json", change: "modified" },
      { path: "axm.lock", change: "modified" },
    ]),
  );
};

describe("axm uninstall", () => {
  it("refuses a version suffix before loading or changing the workspace", async () => {
    const workspace = createTempDir();
    const settingsPath = path.join(workspace.path, "axm.json");
    const settings = "invalid workspace settings must not outrank argument validation\n";
    try {
      fs.writeFileSync(settingsPath, settings);
      const result = await runCli(["uninstall", "--json", "@acme/skills/review@1.2.3"], {
        cwd: workspace.path,
      });
      const document: unknown = JSON.parse(result.stdout);
      expect(result.exitCode).toBe(2);
      expect(document).toMatchObject({
        ok: false,
        code: "usage",
        suggestions: expect.arrayContaining([
          expect.objectContaining({ cmd: "axm uninstall @acme/skills/review" }),
        ]),
      });
      expect(fs.readFileSync(settingsPath, "utf-8")).toBe(settings);
      expect(fs.readdirSync(workspace.path)).toEqual(["axm.json"]);
    } finally {
      workspace.cleanup();
    }
  });

  it("matches skills uninstall output and workspace state on removal and repeat", async () => {
    const name = "root-uninstall-skill";
    const fqn = registryFqn("skills", name);
    const registryDir = createTempDir("axm-registry-");
    const rootWorkspace = createTempDir();
    const typedWorkspace = createTempDir();

    try {
      await publishToRegistry(registryDir.path, "skills", name);
      for (const workspace of [rootWorkspace, typedWorkspace]) {
        await initWorkspace(workspace.path, registryDir.path);
        await installRegistryExtension(workspace.path, "skills", fqn);
      }

      for (const outcome of ["applied", "no-op"]) {
        const root = await runJsonCommand(rootWorkspace.path, ["uninstall", fqn]);
        const typed = await runJsonCommand(typedWorkspace.path, ["skills", "uninstall", name]);

        expect(root.exitCode).toBe(0);
        expect(typed.exitCode).toBe(0);
        if (outcome === "applied") {
          expectAppliedUninstallDocument(root);
          expectAppliedUninstallDocument(typed);
          expectUninstallFootprint(root);
        } else {
          expect(root.stdout).toMatchObject({
            outcome,
            result: {
              contract: "plan-result-v4",
              message: `Nothing to uninstall for skills/${name}`,
              counts: { total: 1, unchanged: 1, committed: 0 },
              units: [{ proposal: "unchanged", state: "unchanged" }],
            },
          });
        }
        expect(root.stdout).toEqual(typed.stdout);
        expect(comparableStderr(root.stderr)).toEqual(comparableStderr(typed.stderr));
        expect(readSettings(rootWorkspace.path)).toEqual(readSettings(typedWorkspace.path));
        expect(readLockfile(rootWorkspace.path)).toEqual(readLockfile(typedWorkspace.path));
        for (const workspace of [rootWorkspace, typedWorkspace]) {
          expect(fs.existsSync(extensionDirForSurface(workspace.path, "skills", name))).toBe(false);
          expect(fs.existsSync(renderedSkillDir(workspace.path, name))).toBe(false);
        }
      }
    } finally {
      registryDir.cleanup();
      rootWorkspace.cleanup();
      typedWorkspace.cleanup();
    }
  });

  it("retires a pack whose package manifest is missing through the root route", async () => {
    const registryDir = createTempDir("axm-registry-");
    const workspace = createTempDir();
    const name = "root-uninstall-unreadable-pack";

    try {
      await publishToRegistry(registryDir.path, "packs", name);
      await initWorkspace(workspace.path, registryDir.path);
      await installRegistryExtension(workspace.path, "packs", registryFqn("packs", name));

      // Retirement after the package content is already gone is the reported
      // case: the manifest the graph gate reads no longer exists.
      const packDir = extensionDirForSurface(workspace.path, "packs", name);
      fs.rmSync(path.join(packDir, "pack.json"));

      const result = await runJsonCommand(workspace.path, [
        "uninstall",
        registryFqn("packs", name),
      ]);

      expect(result.exitCode, `${result.stderr}`).toBe(0);
      expectAppliedUninstallDocument(result);
      const settings = JSON.parse(fs.readFileSync(path.join(workspace.path, "axm.json"), "utf-8"));
      const lockfile = readLockfile(workspace.path);
      expect(settings.packs?.[name]).toBeUndefined();
      expect(lockfile.packs?.[name]).toBeUndefined();
      // Content whose manifest could not be read survives the uninstall.
      expect(fs.existsSync(packDir)).toBe(true);
    } finally {
      registryDir.cleanup();
      workspace.cleanup();
    }
  });
});
