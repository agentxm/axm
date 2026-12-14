import { spawn } from "node:child_process";
import { once } from "node:events";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { createTempDir, runCommand, isolatedCliEnvironment } from "@agentxm/client-e2e-utils";
import { resolveBinaryPath } from "@agentxm/test-support/distribution-targets";
import { ptyIsSupported, runUnderPtyEffect } from "@agentxm/test-support/pty";
import { runInTestScope } from "./test-support/fixture-process.js";
import { stageNpmInstallation } from "./test-support/npm-installation.js";

export const executionBinding = {
  requirements: [
    "system/installability/channels-share-the-verified-executable",
    "cli/machine-errors-use-the-stable-envelope",
  ],
  boundary: "binary",
  rationale:
    "The compiled platform artifact runs through the built launcher in an isolated package layout. A controlled process independently observes argument, input and interruption behavior.",
} as const;

const fixture = () => {
  const temp = createTempDir();
  onTestFinished(() => temp.cleanup());
  const binary = resolveBinaryPath(process.env);
  const installation = stageNpmInstallation(temp.path, binary);
  const cwd = path.join(temp.path, "workspace ü");
  fs.mkdirSync(cwd);
  const options = {
    cwd,
    env: {
      AXM_USER_HOME: temp.path,
      AXM_NO_UPDATE_CHECK: "1",
      AXM_TOKEN: undefined,
      AXM_TOKEN_FILE: undefined,
      SSH_CLIENT: "fixture",
      npm_config_user_agent: "pnpm/12.0.0",
    },
  };
  const run = (args: readonly string[]) =>
    runCommand(process.execPath, [installation.entry, ...args], options);
  return { ...installation, binary, options, run };
};

describe("npm entry", () => {
  it("preserves the native result, closed pipe behavior and failure status", async () => {
    const { binary, entry, options, run } = fixture();
    for (const args of [["--version"], ["--version", "--json"], ["--help", "--json"]]) {
      const direct = await runCommand(binary, args, options);
      expect(direct.exitCode, direct.stderr).toBe(0);
      expect(await run(args)).toEqual(direct);
    }
    const args = ["invalid-command", "--json"];
    const failed = await run(args);
    const direct = await runCommand(binary, args, options);
    expect(failed.exitCode).toBe(direct.exitCode);
    expect(JSON.parse(failed.stdout)).toMatchObject({
      ok: false,
      code: JSON.parse(direct.stdout).code,
    });
    const closed = { ...options, closedStdout: true };
    const piped = await runCommand(process.execPath, [entry, "--help"], closed);
    expect(piped.exitCode).toBe((await runCommand(binary, ["--help"], closed)).exitCode);
  }, 60_000);

  it("rejects missing, mismatched and unlaunchable packages before AXM starts", async () => {
    const { entry, installed, manifest, run, options } = fixture();
    const contents = fs.readFileSync(manifest, "utf8");
    const failure = async () => {
      const result = await run(["--version", "--json"]);
      expect(result.exitCode, result.stderr).toBe(10);
      expect(result.stderr).toBe("");
      expect(JSON.parse(result.stdout)).toMatchObject({
        ok: false,
        code: "internal",
        detail: expect.stringContaining("optional dependencies"),
      });
      expect(fs.readdirSync(options.cwd)).toEqual([]);
    };
    if (process.platform !== "win32") {
      fs.chmodSync(installed, 0o644);
      await failure();
      fs.chmodSync(installed, 0o755);
    }
    fs.writeFileSync(manifest, JSON.stringify({ ...JSON.parse(contents), version: "10000.0.0" }));
    await failure();
    fs.writeFileSync(manifest, JSON.stringify({ ...JSON.parse(contents), cpu: ["wrong"] }));
    await failure();
    fs.writeFileSync(manifest, contents);
    fs.writeFileSync(installed, "#!/bin/sh\nexit 0\n");
    await failure();
    fs.unlinkSync(installed);
    await failure();
    fs.unlinkSync(manifest);
    await failure();
    const text = await run(["--version"]);
    expect(text.stdout).toBe("");
    expect(text.stderr).toContain("Reinstall axm.sh@");
    const unsupported = await runCommand(
      process.execPath,
      [
        "--import=data:text/javascript,Object.defineProperty(process,'arch',{value:'unsupported'})",
        entry,
        "--json",
      ],
      options,
    );
    expect(unsupported.exitCode, unsupported.stderr).toBe(2);
    expect(JSON.parse(unsupported.stdout)).toMatchObject({ ok: false, code: "usage" });
  }, 60_000);

  it("passes argument boundaries, stdin, environment, working directory, streams and exit status", async () => {
    const { entry, installed, options } = fixture();
    // A local probe stands in only for the child process, never for the launcher.
    fs.copyFileSync(process.execPath, installed);
    const args = ["", "quoted ' text", "a b", "Ω", "--", "$literal", "x&y"];
    const probe =
      'process.stdout.write(JSON.stringify([process.argv.slice(1),process.cwd(),process.env.AXM_NO_UPDATE_CHECK,require("node:fs").readFileSync(0,"utf8")]));process.stderr.write("diagnostic");process.exitCode=7';
    const child = spawn(process.execPath, [entry, "-e", probe, ...args], {
      cwd: options.cwd,
      env: isolatedCliEnvironment(options.env),
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    child.stdout.on("data", (value: Buffer) => stdout.push(value));
    child.stderr.on("data", (value: Buffer) => stderr.push(value));
    child.stdin.end("input");
    const [status] = await once(child, "close");
    expect(status, Buffer.concat(stderr).toString()).toBe(7);
    expect(JSON.parse(Buffer.concat(stdout).toString())).toEqual([
      args,
      fs.realpathSync(options.cwd),
      "1",
      "input",
    ]);
    expect(Buffer.concat(stderr).toString()).toBe("diagnostic");
  });

  it.skipIf(!ptyIsSupported)("shares the terminal and delivers one raw-mode Ctrl+C", async () => {
    const { entry, installed, options } = fixture();
    fs.copyFileSync(process.execPath, installed);
    const probe = `
      if (![process.stdin, process.stdout, process.stderr].every(stream => stream.isTTY)) process.exit(2);
      process.stdin.setRawMode(true);
      process.stdin.once("data", (input) => {
        process.stdin.setRawMode(false);
        if (input.length !== 1 || input[0] !== 3) process.exit(4);
        process.stdout.write("stopped");
        process.exit(83);
      });
      process.stdout.write("ready");
      setTimeout(() => process.exit(84), 3000);
    `;
    const result = await runInTestScope(
      runUnderPtyEffect({ runtime: "binary", path: process.execPath }, [entry, "-e", probe], {
        cwd: options.cwd,
        env: isolatedCliEnvironment(options.env),
        actions: [{ awaiting: "ready" }, { send: "\x03" }],
        awaitTimeout: 5_000,
        exitTimeout: 5_000,
      }),
    );
    expect(result.exitCode, result.transcript).toBe(83);
    expect(result.transcript.match(/stopped/gu)).toHaveLength(1);
    expect(result.rawModeRestored).toBe(true);
  });

  it.skipIf(process.platform === "win32")(
    "forwards a directed interrupt once and waits for shutdown",
    async () => {
      const { entry, installed, options } = fixture();
      fs.copyFileSync(process.execPath, installed);
      const probe =
        'process.on("SIGINT",()=>{process.stdout.write("stopped");setImmediate(()=>process.exit(83))});process.stdout.write("ready");setTimeout(()=>process.exit(84),5000);';
      const child = spawn(process.execPath, [entry, "-e", probe], {
        cwd: options.cwd,
        env: isolatedCliEnvironment(options.env),
        timeout: 10_000,
      });
      const output: Buffer[] = [];
      child.stdout.on("data", (value: Buffer) => output.push(value));
      const closed = once(child, "close");
      await Promise.race([once(child.stdout, "data"), closed]);
      child.kill("SIGINT");
      expect((await closed)[0]).toBe(83);
      expect(Buffer.concat(output).toString()).toBe("readystopped");
    },
  );

  it("recognizes the global npm owner through its shim despite an inherited pnpm user agent", async () => {
    const temp = createTempDir();
    onTestFinished(() => temp.cleanup());
    const home = fs.realpathSync(temp.path);
    const prefix = path.join(home, "npm global");
    const windows = process.platform === "win32";
    const { entry } = stageNpmInstallation(
      windows ? prefix : path.join(prefix, "lib"),
      resolveBinaryPath(process.env),
    );
    const shim = windows ? entry : path.join(prefix, "bin", "axm");
    if (!windows) {
      fs.mkdirSync(path.dirname(shim), { recursive: true });
      fs.symlinkSync(entry, shim);
    }
    // Windows folds environment key case. Override the runner's uppercase
    // prefix so npm cannot select the machine-wide installation.
    const options = {
      cwd: home,
      env: {
        AXM_USER_HOME: home,
        HOME: home,
        USERPROFILE: home,
        AXM_NO_UPDATE_CHECK: "1",
        COREPACK_ENABLE_NETWORK: "0",
        NPM_CONFIG_PREFIX: prefix,
        npm_config_offline: "true",
        npm_config_user_agent: "pnpm/12.0.0",
      },
    };
    const root = await runCommand("npm", ["root", "-g"], options);
    expect(root.exitCode, root.stderr).toBe(0);
    expect(fs.realpathSync.native(root.stdout.trim())).toBe(
      fs.realpathSync.native(path.join(prefix, windows ? "" : "lib", "node_modules")),
    );
    const result = await runCommand(
      process.execPath,
      [shim, "upgrade", "1.0.0", "--preview", "--json"],
      options,
    );
    expect(result.exitCode, result.stdout + result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ result: { ownership: { method: "npm" } } });
  });

  it("does not hand a project installation to a global manager", async () => {
    const { run } = fixture();
    const result = await run(["upgrade", "1.0.0", "--preview", "--json"]);
    expect(result.exitCode).not.toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
      ok: false,
      suggestions: expect.arrayContaining([
        expect.objectContaining({ description: expect.stringContaining("pin") }),
      ]),
    });
  });
});
