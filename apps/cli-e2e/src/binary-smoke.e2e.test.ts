import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import { createBinaryRunner, createTempDir } from "@agentxm/client-e2e-utils";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { resolveBinaryPath } from "@agentxm/test-support/distribution-targets";
import { snapshotTree } from "@agentxm/test-support";
import { writeMalformedWorkspaceState } from "./test-support/malformed-workspace-fixture.js";
import { makeEnvironmentProcessFixture } from "./test-support/environment-process-fixture.js";
import { getOutput } from "./test-helpers.js";

/**
 * Binds this file's evidence to the requirement identities it executes. The
 * literal shape is read by the specification catalog.
 */
export const executionBinding = {
  requirements: [
    "system/compatibility/supported-platform-matrix",
    "cli/startup-controls-conform-to-parser",
    "cli/command-help-is-complete",
    "cli/unknown-commands-remain-usage-errors",
    "cli/agents/remove/removes-membership-and-owned-outputs",
  ],
  boundary: "binary",
  rationale:
    "Executes the compiled platform binary, proving startup flag equivalence on help and failed dispatch, and native Skill lifecycle on the selected filesystem, including case aliases, canonical-byte preservation, user-owned directory routing, remaining consumers, and the zero-agent shared policy.",
} as const;

const binaryPath = resolveBinaryPath(process.env);

const runBinary = createBinaryRunner(binaryPath);

const writeJson = (filePath: string, value: unknown): void => {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
};

const parseInstallMethod = (stdout: string): unknown => {
  const document: unknown = JSON.parse(stdout);
  if (typeof document !== "object" || document === null || !("result" in document)) {
    return undefined;
  }
  const result = document.result;
  if (typeof result !== "object" || result === null || !("ownership" in result)) {
    return undefined;
  }
  const ownership = result.ownership;
  if (typeof ownership !== "object" || ownership === null || !("method" in ownership)) {
    return undefined;
  }
  return ownership.method;
};

describe("binary subject identity", () => {
  it("uses the explicitly identified artifact", () => {
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });
    vi.stubEnv("AXM_BINARY_SOURCE", "artifact");
    vi.stubEnv("AXM_BINARY_PATH", "/qualified/artifact");
    expect(resolveBinaryPath(process.env)).toBe("/qualified/artifact");
  });

  it("rejects an absent artifact identity", () => {
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });
    vi.stubEnv("AXM_BINARY_SOURCE", "artifact");
    vi.stubEnv("AXM_BINARY_PATH", undefined);
    expect(() => resolveBinaryPath(process.env)).toThrow("requires an identified artifact");
  });
});

describe("compiled binary smoke", () => {
  it("honors machine output before dispatch and protects credential stdout", async () => {
    const fixture = makeEnvironmentProcessFixture(runBinary);
    onTestFinished(fixture.cleanup);
    const invoke = (args: ReadonlyArray<string>) =>
      fixture.run(args, { AXM_TELEMETRY: "0", AXM_TRACE: "0" });
    writeMalformedWorkspaceState(fixture.invoking, fixture.applicationHome);
    const before = snapshotTree(fixture.root);
    const baseline = await invoke(["update", "-j", "-h"]);
    expect(baseline.exitCode, baseline.stdout + baseline.stderr).toBe(0);
    expect(JSON.parse(baseline.stdout)).toMatchObject({
      type: "help",
      usage: expect.stringContaining("axm update "),
    });
    for (const args of [
      ["update", "-jh"],
      ["-qj", "update", "--help"],
      ["--json=true", "update", "-h"],
    ]) {
      const result = await invoke(args);
      expect(result.exitCode, result.stdout + result.stderr).toBe(0);
      expect(result.stdout).toBe(baseline.stdout);
      expect(result.stderr).toBe(baseline.stderr);
    }
    expect(snapshotTree(fixture.root)).toEqual(before);
    for (const args of [
      ["unknown-command", "-jh"],
      ["view", "-qj"],
      ["lint", "--preview", "-qj"],
      ["update", "-qj", "--unknown-flag"],
    ]) {
      const result = await invoke(args);
      expect(result.exitCode, result.stdout + result.stderr).toBe(2);
      expect(JSON.parse(result.stdout)).toMatchObject({ ok: false, code: "usage" });
    }
    const reserved = await invoke(["token", "show", "--plain", "-jh"]);
    expect(reserved.exitCode).toBe(2);
    expect(reserved.stdout).toBe("");
    expect(reserved.stderr).toContain("--plain");
  });

  it("preserves native case aliases and remaining Skill consumers", async () => {
    const parent = process.env["AXM_NATIVE_FIXTURE_PARENT"] ?? os.tmpdir();
    const temp = fs.mkdtempSync(path.join(parent, "axm-native-case-"));
    onTestFinished(() => {
      fs.rmSync(temp, { recursive: true });
      expect(fs.existsSync(temp), "native filesystem fixture removed before volume detach").toBe(
        false,
      );
    });
    const root = fs.realpathSync(temp);
    const home = path.join(root, "home");
    const native = path.join(root, ".Agents", "skills");
    const alias = path.join(root, ".claude", "skills");
    const source = path.join(root, "vendor", "review");
    const sourceFile = path.join(source, "src", "SKILL.md");
    const body =
      "---\nname: review\ndescription: Native case fixture\n---\n\n# Preserve these canonical bytes\n";
    fs.mkdirSync(home);
    fs.mkdirSync(native, { recursive: true });
    fs.mkdirSync(path.dirname(alias));
    fs.symlinkSync(native, alias, process.platform === "win32" ? "junction" : "dir");
    const routing = fs.readlinkSync(alias);
    const foldsCase = fs.existsSync(path.join(root, ".agents", "skills"));
    // The macOS release lane names its expected filesystem mode explicitly.
    // Probe the selected volume rather than inferring its behavior from the OS.
    const expectedCase = process.env["AXM_EXPECT_FILESYSTEM_CASE"];
    if (expectedCase !== undefined && expectedCase !== "") {
      expect(["sensitive", "insensitive"]).toContain(expectedCase);
      expect(foldsCase).toBe(expectedCase === "insensitive");
    }
    writeJson(path.join(root, "axm.json"), {
      owner: "@acme",
      agents: ["claude-code", "codex"],
    });
    writeJson(path.join(source, "skill.json"), {
      owner: "@acme",
      type: "skill",
      name: "review",
      version: "1.0.0",
      description: "Native case fixture",
    });
    fs.mkdirSync(path.dirname(sourceFile));
    fs.writeFileSync(sourceFile, body);
    const environment = {
      AXM_USER_HOME: home,
      HOME: home,
      USERPROFILE: home,
      XDG_CONFIG_HOME: path.join(home, ".config"),
      AXM_NO_UPDATE_CHECK: "1",
    };
    for (const args of [
      ["install", source, "--skill", "review"],
      ["agents", "remove", "claude-code"],
      ["sync"],
      ["agents", "remove", "codex"],
    ]) {
      const started = performance.now();
      const result = await runBinary([...args, "--non-interactive", "--json", "--debug"], {
        cwd: root,
        env: environment,
      });
      console.info(
        `Native lifecycle ${args[0]} completed in ${Math.round(performance.now() - started)}ms`,
      );
      expect(result.exitCode, `${args.join(" ")}\n${getOutput(result)}`).toBe(0);
      expect(fs.readFileSync(sourceFile, "utf8")).toBe(body);
      expect(fs.readlinkSync(alias)).toBe(routing);
      expect(
        fs.readFileSync(path.join(root, ".agents", "skills", "review", "SKILL.md"), "utf8"),
      ).toBe(body);
      if (args[0] !== "install") expect(fs.existsSync(path.join(native, "review"))).toBe(foldsCase);
    }
    const removal = await runBinary(
      ["skills", "uninstall", "review", "--non-interactive", "--json"],
      {
        cwd: root,
        env: environment,
      },
    );
    expect(removal.exitCode, getOutput(removal)).toBe(0);
    expect(fs.readFileSync(sourceFile, "utf8")).toBe(body);
    expect(fs.readlinkSync(alias)).toBe(routing);
    expect(fs.existsSync(path.join(root, ".agents", "skills", "review"))).toBe(false);
    expect(fs.readdirSync(native)).toEqual([]);
  }, 600_000);

  it("exits 0 with --version and prints a semver", async () => {
    const result = await runBinary(["--version"]);

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toMatch(/^\d+\.\d+\.\d+(?:[-+][^\s]+)?$/);
  });

  it("returns deterministic Knowledge identities and ordering through the compiled binary", async () => {
    const temp = createTempDir();
    const environment = {
      AXM_USER_HOME: temp.path,
      HOME: temp.path,
      USERPROFILE: temp.path,
    };
    try {
      const sourceRoot = path.join(temp.path, "knowledge-source");
      writeJson(path.join(sourceRoot, "knowledge.json"), {
        owner: "@acme",
        type: "knowledge",
        name: "platform",
        version: "1.0.0",
        description: "Portable discovery fixture.",
        format: { name: "okf", version: "0.2" },
        bundleRoot: "src",
      });
      fs.mkdirSync(path.join(sourceRoot, "src"), { recursive: true });
      fs.writeFileSync(
        path.join(sourceRoot, "src", "index.md"),
        '---\nokf_version: "0.2"\n---\n# Platform\n',
      );
      for (const [id, title] of [
        ["alpha", "Alpha"],
        ["beta", "Beta"],
      ]) {
        fs.writeFileSync(
          path.join(sourceRoot, "src", `${id}.md`),
          `---\ntype: reference\ndescription: ${title} concept\n---\n# ${title}\n`,
        );
      }
      const setup = await runBinary(
        ["init", "--yes", "--scope", "project", "--agent", "claude-code", "--non-interactive"],
        {
          cwd: temp.path,
          env: environment,
        },
      );
      expect(setup.exitCode, getOutput(setup)).toBe(0);
      const settingsPath = path.join(temp.path, "axm.json");
      writeJson(settingsPath, {
        agents: [],
        knowledge: { platform: { source: "./knowledge-source", enabled: true } },
      });
      const install = await runBinary(["sync", "--scope", "project", "--non-interactive"], {
        cwd: temp.path,
        env: environment,
      });
      expect(install.exitCode, getOutput(install)).toBe(0);
      const query = await runBinary(["knowledge", "concepts", "query", "--json"], {
        cwd: temp.path,
        env: environment,
      });
      expect(query.exitCode, getOutput(query)).toBe(0);
      const document = JSON.parse(query.stdout);
      expect(
        document.result.items.map((item: { ref: { conceptId: string } }) => item.ref.conceptId),
      ).toEqual(["alpha", "beta"]);
    } finally {
      temp.cleanup();
    }
  });

  it("recognizes a compiled binary launched from the script install directory", async () => {
    const temp = createTempDir();
    const versionResult = await runBinary(["--version"]);
    expect(versionResult.exitCode).toBe(0);
    const version = versionResult.stdout.trim();
    const installedBinary = path.join(
      temp.path,
      ".axm",
      "bin",
      process.platform === "win32" ? "axm.exe" : "axm",
    );

    try {
      fs.mkdirSync(path.dirname(installedBinary), { recursive: true });
      fs.copyFileSync(binaryPath, installedBinary);
      if (process.platform !== "win32") fs.chmodSync(installedBinary, 0o755);
      fs.writeFileSync(
        path.join(temp.path, ".axm", "install-meta.json"),
        JSON.stringify({ method: "script", executablePath: installedBinary }),
      );

      const result = await createBinaryRunner(installedBinary)(
        version.includes("-preview.")
          ? ["upgrade", version.split("-preview.")[0] ?? "", "--preview", "--json"]
          : ["upgrade", version, "--json"],
        {
          env: {
            AXM_USER_HOME: temp.path,
            HOME: temp.path,
            USERPROFILE: temp.path,
            npm_config_user_agent: "",
          },
        },
      );

      expect(result.exitCode, getOutput(result)).toBe(0);
      expect(parseInstallMethod(result.stdout), result.stdout).toBe("script");
    } finally {
      temp.cleanup();
    }
  });
});
