import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import {
  createBinaryRunner,
  createCliRunner,
  createTempDir,
  isolatedCliEnvironment,
  runCommand,
  type CliResult,
} from "./index.js";

afterEach(() => vi.unstubAllEnvs());

describe("CLI runtime isolation", () => {
  it("keeps parent credentials out of fixtures unless they select their own sources", () => {
    vi.stubEnv("SSH_CLIENT", undefined);
    vi.stubEnv("AXM_TOKEN", "parent-token");
    vi.stubEnv("AXM_TOKEN_FILE", "parent-token-file");
    const isolated = isolatedCliEnvironment();
    expect(isolated.SSH_CLIENT).toBeTruthy();
    expect(isolated.AXM_TOKEN).toBeFalsy();
    expect(isolated.AXM_TOKEN_FILE).toBeFalsy();

    const explicit = isolatedCliEnvironment({
      SSH_CLIENT: undefined,
      AXM_TOKEN: "fixture-token",
    });
    expect(explicit.SSH_CLIENT).toBeUndefined();
    expect(explicit.AXM_TOKEN).toBe("fixture-token");
    const fromFile = isolatedCliEnvironment({ AXM_TOKEN_FILE: "fixture-file" });
    expect(fromFile.AXM_TOKEN_FILE).toBe("fixture-file");
    expect(fromFile.AXM_TOKEN).toBeFalsy();
  });

  // This fixture models a POSIX version-manager shim; it needs no installed Bun.
  it.skipIf(process.platform === "win32")(
    "resolves the parent runtime before isolating HOME and preserves both child channels",
    async () => {
      const { path: root, cleanup } = createTempDir("axm-runtime-isolation-");
      try {
        const bin = path.join(root, "bin");
        const parentHome = path.join(root, "parent-home");
        const isolatedHome = path.join(root, "isolated-home");
        for (const directory of [bin, parentHome, isolatedHome]) fs.mkdirSync(directory);
        fs.symlinkSync(process.execPath, path.join(bin, "node"));

        const runtime = path.join(bin, "fixture-bun-runtime");
        fs.writeFileSync(
          runtime,
          `#!/usr/bin/env node
const { spawnSync } = require("node:child_process");
const [verb, artifact, ...args] = process.argv.slice(2);
if (verb !== "run" || artifact === undefined) process.exit(91);
const child = spawnSync(process.execPath, [artifact, ...args], {
  env: process.env,
  stdio: "inherit",
});
process.exitCode = child.status ?? 92;
`,
          { mode: 0o755 },
        );
        fs.writeFileSync(
          path.join(bin, "bun"),
          `#!/usr/bin/env node
const { spawnSync } = require("node:child_process");
if (process.env.HOME !== ${JSON.stringify(parentHome)}) {
  process.stderr.write("mise bun@fixture bootstrapped inside isolated HOME\\n");
}
if (process.argv[2] === "--print" && process.argv[3] === "process.execPath") {
  process.stdout.write(${JSON.stringify(runtime)} + "\\n");
} else {
  const child = spawnSync(${JSON.stringify(runtime)}, process.argv.slice(2), {
    env: process.env,
    stdio: "inherit",
  });
  process.exitCode = child.status ?? 93;
}
`,
          { mode: 0o755 },
        );
        const artifact = path.join(root, "fixture-cli.cjs");
        fs.writeFileSync(
          artifact,
          `process.stdout.write(JSON.stringify({ home: process.env.HOME, args: process.argv.slice(2) }) + "\\n");
process.stderr.write(JSON.stringify({ diagnostic: "actual child stderr" }) + "\\n");
process.exitCode = 7;
`,
        );
        vi.stubEnv("HOME", parentHome);
        vi.stubEnv("PATH", bin);
        const options = { cwd: root, env: { HOME: isolatedHome }, timeout: 10_000 };

        const runCli = createCliRunner(artifact);
        fs.renameSync(runtime, `${runtime}.pending`);
        await expect(runCli([], options)).rejects.toThrow("Bun did not identify");
        fs.renameSync(`${runtime}.pending`, runtime);
        const result = await runCli(["--json"], options);
        expect(result.exitCode).toBe(7);
        expect(result.stdout).toBe(JSON.stringify({ home: isolatedHome, args: ["--json"] }));
        expect(result.stderr).toBe(JSON.stringify({ diagnostic: "actual child stderr" }));
      } finally {
        cleanup();
      }
    },
  );
});

it("isolates child credentials and Git settings with both output modes", async () => {
  const parentKeys = [
    "GIT_DIR",
    "GIT_EXEC_PATH",
    "GIT_CONFIG_COUNT",
    "GIT_CONFIG_KEY_0",
    "GIT_CONFIG_VALUE_0",
    "ACTIONS_ID_TOKEN_REQUEST_TOKEN",
    "ACTIONS_ID_TOKEN_REQUEST_URL",
    "AXM_TOKEN",
    "AXM_TOKEN_FILE",
  ];
  for (const key of parentKeys) vi.stubEnv(key, "parent");
  // Report names only, so a failing test never prints a credential.
  const args = [
    "--eval",
    `const leaked = ${JSON.stringify(parentKeys)}.filter(key => process.env[key]);
     console.log(JSON.stringify(leaked));
     console.error("warning");
     process.exitCode = 2;`,
  ];
  const result = await createBinaryRunner(process.execPath)(args, {
    timeout: undefined,
    exactOutput: true,
  });
  expectTypeOf(result).toEqualTypeOf<CliResult>();
  expect(result).toEqual({ exitCode: 2, stdout: "[]\n", stderr: "warning\n" });
  expect(await runCommand(process.execPath, args)).toEqual({
    exitCode: 2,
    stdout: "[]",
    stderr: "warning",
  });
});
