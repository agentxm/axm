import { createTempDir } from "@agentxm/client-e2e-utils";
import { configuredRegistryFixturePath } from "./test-support/retained-paths.js";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { parse as parseToml } from "smol-toml";
import { normalizeWorkspacePaths, runCli } from "./utils.js";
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
    "cli/uninstall/retires-a-desired-pack-whose-package-is-unreadable",
    "cli/uninstall/rejects-versioned-root-targets",
  ],
  boundary: "process",
  rationale:
    "Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.",
} as const;

const OWNER = "@test";
const PUBLISH_ENV = { AXM_TOKEN: "e2e-test-token" };

type UninstallSurface = "skills" | "packs";

interface JsonCommandResult {
  readonly exitCode: number;
  /** Parity-comparable machine document: invocation-specific fields removed. */
  readonly stdout: unknown;
  /** The raw `result` payload for direct document assertions. */
  readonly result: Readonly<Record<string, unknown>>;
  readonly stderr: string;
}

interface UninstallCase {
  readonly label: string;
  readonly surface: UninstallSurface;
  readonly name: string;
  readonly version: string;
  readonly publishToRegistry: (registryPath: string) => Promise<void>;
  readonly assertAdditionalCleanup?: (
    rootWorkspacePath: string,
    typedWorkspacePath: string,
  ) => void;
}

const registryFqn = (surface: UninstallSurface, name: string, version?: string) =>
  version === undefined ? `${OWNER}/${surface}/${name}` : `${OWNER}/${surface}/${name}@${version}`;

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

const publishSkillToRegistry = (registryPath: string, name: string) =>
  publishExtension({
    registryLocation: `file://${registryPath}`,
    owner: OWNER,
    plural: "skills",
    name,
  });

const publishPackToRegistry = async (registryPath: string, name: string) => {
  const workspace = createTempDir();

  try {
    await initWorkspace(workspace.path, registryPath);

    const createResult = await runCli(["packs", "new", name, "--owner", OWNER], {
      cwd: workspace.path,
    });
    expect(
      createResult.exitCode,
      `stdout:\n${createResult.stdout}\n\nstderr:\n${createResult.stderr}`,
    ).toBe(0);

    const publishResult = await runCli(["packs", "publish", registryFqn("packs", name)], {
      cwd: workspace.path,
      env: PUBLISH_ENV,
    });
    expect(
      publishResult.exitCode,
      `stdout:\n${publishResult.stdout}\n\nstderr:\n${publishResult.stderr}`,
    ).toBe(0);
  } finally {
    workspace.cleanup();
  }
};

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const normalizeJsonValue = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map((entry) => normalizeJsonValue(entry));
  }

  if (typeof value !== "object" || value === null) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => key !== "command" && key !== "installedAt" && key !== "updatedAt")
      .map(([key, entry]) => [key, normalizeJsonValue(entry)]),
  );
};

const readSettings = (workspacePath: string): unknown =>
  normalizeJsonValue(JSON.parse(fs.readFileSync(path.join(workspacePath, "axm.json"), "utf-8")));

const readLockfile = (workspacePath: string): unknown =>
  normalizeJsonValue(parseToml(fs.readFileSync(path.join(workspacePath, "axm.lock"), "utf-8")));

const documentResult = (document: unknown): Readonly<Record<string, unknown>> => {
  if (!isRecord(document) || !isRecord(document["result"])) {
    throw new Error(`machine document has no result payload: ${JSON.stringify(document)}`);
  }
  return document["result"];
};

// Progress events carry a wall-clock `atMs` by design; parity between two
// invocations is over the event sequence with that free field folded out.
const comparableStderr = (stderr: string): string =>
  stderr
    .split("\n")
    .map((line) => {
      try {
        const parsed: unknown = JSON.parse(line);
        if (
          typeof parsed === "object" &&
          parsed !== null &&
          "event" in parsed &&
          typeof parsed.event === "object" &&
          parsed.event !== null
        ) {
          const entries = Object.entries(parsed.event);
          const started = entries.some(
            ([key, value]) => key === "_tag" && value === "OperationStarted",
          );
          // The root form and the typed form label the operation differently
          // by design; parity is over every other field of the lifecycle.
          const comparable = Object.fromEntries(
            entries.filter(([key]) => key !== "atMs" && !(started && key === "name")),
          );
          return JSON.stringify({ ...parsed, event: comparable });
        }
        return line;
      } catch {
        return line;
      }
    })
    .join("\n");

const runJsonCommand = async (
  workspacePath: string,
  args: ReadonlyArray<string>,
): Promise<JsonCommandResult> => {
  const result = await runCli([...args, "--json"], { cwd: workspacePath });
  const document: unknown = JSON.parse(result.stdout);

  return {
    exitCode: result.exitCode,
    stdout: normalizeWorkspacePaths(normalizeJsonValue(document), workspacePath),
    result: documentResult(document),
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

const expectWorkspaceStateEquivalent = (rootWorkspacePath: string, typedWorkspacePath: string) => {
  expect(readSettings(rootWorkspacePath)).toEqual(readSettings(typedWorkspacePath));
  expect(readLockfile(rootWorkspacePath)).toEqual(readLockfile(typedWorkspacePath));
};

const expectSameCanonicalState = (
  rootWorkspacePath: string,
  typedWorkspacePath: string,
  surface: UninstallSurface,
  name: string,
) => {
  const rootExists = fs.existsSync(extensionDirForSurface(rootWorkspacePath, surface, name));
  const typedExists = fs.existsSync(extensionDirForSurface(typedWorkspacePath, surface, name));

  expect(rootExists).toBe(typedExists);

  expect(rootExists).toBe(false);
};

const uninstallCases: ReadonlyArray<UninstallCase> = [
  {
    label: "skill",
    surface: "skills",
    name: "root-uninstall-skill",
    version: "0.1.0",
    publishToRegistry: (registryPath: string) =>
      publishSkillToRegistry(registryPath, "root-uninstall-skill"),
    assertAdditionalCleanup: (rootWorkspacePath: string, typedWorkspacePath: string) => {
      expect(fs.existsSync(renderedSkillDir(rootWorkspacePath, "root-uninstall-skill"))).toBe(
        false,
      );
      expect(fs.existsSync(renderedSkillDir(typedWorkspacePath, "root-uninstall-skill"))).toBe(
        false,
      );
    },
  },
];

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

  it.each(uninstallCases)(
    "matches $surface uninstall output and workspace state for $label registry FQNs",
    async ({ surface, name, publishToRegistry, assertAdditionalCleanup }) => {
      const registryDir = createTempDir("axm-registry-");
      const rootWorkspace = createTempDir();
      const typedWorkspace = createTempDir();

      try {
        await publishToRegistry(registryDir.path);
        await initWorkspace(rootWorkspace.path, registryDir.path);
        await initWorkspace(typedWorkspace.path, registryDir.path);

        await installRegistryExtension(rootWorkspace.path, surface, registryFqn(surface, name));
        await installRegistryExtension(typedWorkspace.path, surface, registryFqn(surface, name));

        const rootResult = await runJsonCommand(rootWorkspace.path, [
          "uninstall",
          registryFqn(surface, name),
        ]);
        const typedResult = await runJsonCommand(typedWorkspace.path, [surface, "uninstall", name]);

        expect(rootResult.exitCode).toBe(0);
        expect(typedResult.exitCode).toBe(0);
        expectAppliedUninstallDocument(rootResult);
        expectAppliedUninstallDocument(typedResult);
        expectUninstallFootprint(rootResult);
        expect(rootResult.stdout).toEqual(typedResult.stdout);
        expect(comparableStderr(rootResult.stderr)).toBe(comparableStderr(typedResult.stderr));
        expectWorkspaceStateEquivalent(rootWorkspace.path, typedWorkspace.path);
        expectSameCanonicalState(rootWorkspace.path, typedWorkspace.path, surface, name);
        assertAdditionalCleanup?.(rootWorkspace.path, typedWorkspace.path);

        const rootSecondPass = await runJsonCommand(rootWorkspace.path, [
          "uninstall",
          registryFqn(surface, name),
        ]);
        const typedSecondPass = await runJsonCommand(typedWorkspace.path, [
          surface,
          "uninstall",
          name,
        ]);

        expect(rootSecondPass.exitCode).toBe(0);
        expect(typedSecondPass.exitCode).toBe(0);
        expect(rootSecondPass.stdout).toMatchObject({
          outcome: "no-op",
          result: { contract: "plan-result-v4", counts: { total: 0, committed: 0 } },
        });
        expect(rootSecondPass.stdout).toEqual(typedSecondPass.stdout);
        expect(comparableStderr(rootSecondPass.stderr)).toBe(
          comparableStderr(typedSecondPass.stderr),
        );
        expectWorkspaceStateEquivalent(rootWorkspace.path, typedWorkspace.path);
        expectSameCanonicalState(rootWorkspace.path, typedWorkspace.path, surface, name);
        assertAdditionalCleanup?.(rootWorkspace.path, typedWorkspace.path);
      } finally {
        registryDir.cleanup();
        rootWorkspace.cleanup();
        typedWorkspace.cleanup();
      }
    },
  );

  it("retires a pack whose package manifest is missing through the root route", async () => {
    const registryDir = createTempDir("axm-registry-");
    const workspace = createTempDir();
    const name = "root-uninstall-unreadable-pack";

    try {
      await publishPackToRegistry(registryDir.path, name);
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
      const lockfile = readLockDocument(lockfilePath(workspace.path));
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
