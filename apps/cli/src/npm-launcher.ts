#!/usr/bin/env node
import { spawn } from "node:child_process";
import {
  accessSync,
  closeSync,
  constants,
  lstatSync,
  openSync,
  readFileSync,
  readSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import platforms from "@agentxm/cli-maintenance/platforms.json" with { type: "json" };
import type { JsonErrorEnvelope } from "./cli-runtime/json-envelope.js";
import { loadVersion } from "./version.js";

const args = process.argv.slice(2);
const version = loadVersion();
const host = `${process.platform}-${process.arch}`;

const fail = async (code: "usage" | "internal", detail: string) => {
  const { resolveFormatFromArgv } = await import("./cli-runtime/resolve-format.js");
  const title = code === "usage" ? "Unsupported AXM platform" : "Incomplete AXM installation";
  process.exitCode = code === "usage" ? 2 : 10;
  // Only a broken installation needs the error renderer. The success path
  // starts no application services and the child owns all of its output.
  const { writeOutput } = await import("./screen/streams.js");
  const Effect = await import("effect/Effect");
  const envelope = { ok: false, code, title, detail } satisfies JsonErrorEnvelope;
  const output =
    resolveFormatFromArgv(args) === "json"
      ? writeOutput(process.stdout, "stdout", `${JSON.stringify(envelope)}\n`)
      : writeOutput(process.stderr, "stderr", `${title}. ${detail}\n`);
  // eslint-disable-next-line no-restricted-syntax -- The npm process owns delivery when there is no child to run.
  await Effect.runPromiseExit(output);
};

const matches = (selector: unknown, expected: string) =>
  Array.isArray(selector) && selector.length === 1 && selector[0] === expected;

// Reject a truncated file or a script before the OS can dispatch it to
// an interpreter. Full executable identity is checked at pack and install.
const hasNativeHeader = (file: string, platform: string) => {
  const fd = openSync(file, "r");
  try {
    const header = Buffer.alloc(4);
    if (readSync(fd, header, 0, header.length, 0) !== header.length) return false;
    if (platform === "win32") return header.readUInt16BE() === 0x4d5a; // PE
    if (platform === "linux") return header.readUInt32BE() === 0x7f454c46; // ELF
    return header.readUInt32LE() === 0xfeedfacf; // 64-bit Mach-O
  } finally {
    closeSync(fd);
  }
};

const executableFor = (target: (typeof platforms)[number]) => {
  // Node's ESM resolver starts at this file and ignores NODE_PATH. A hoisted
  // dependency and a pnpm symlink are both valid installation layouts.
  const manifest = fileURLToPath(import.meta.resolve(`${target.packageName}/package.json`));
  const pkg: unknown = JSON.parse(readFileSync(manifest, "utf8"));
  if (
    typeof pkg !== "object" ||
    pkg === null ||
    !("name" in pkg) ||
    pkg.name !== target.packageName ||
    !("version" in pkg) ||
    pkg.version !== version ||
    !("os" in pkg) ||
    !matches(pkg.os, target.platform) ||
    !("cpu" in pkg) ||
    !matches(pkg.cpu, target.arch) ||
    (target.platform === "linux" ? !("libc" in pkg) || !matches(pkg.libc, "glibc") : "libc" in pkg)
  )
    return undefined;
  // The executable name participates in macOS Keychain authorization.
  const file = join(dirname(manifest), target.platform === "win32" ? "axm.exe" : "axm");
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.size === 0) return undefined;
  accessSync(file, constants.X_OK);
  return hasNativeHeader(file, target.platform) ? file : undefined;
};

const hasGlibc = () => {
  process.report.excludeEnv = true;
  const report = process.report.getReport();
  return (
    "header" in report &&
    typeof report.header === "object" &&
    report.header !== null &&
    "glibcVersionRuntime" in report.header
  );
};

const launch = async () => {
  const target = platforms.find(
    ({ platform, arch }) => platform === process.platform && arch === process.arch,
  );
  if (!target || (process.platform === "linux" && !hasGlibc())) {
    return fail(
      "usage",
      `axm.sh@${version} cannot run on ${host}. Use macOS or glibc Linux on arm64 or x64, or Windows on x64.`,
    );
  }
  const incomplete = () =>
    fail(
      "internal",
      `Reinstall axm.sh@${version} with optional dependencies enabled for ${host}. Expected ${target.packageName}@${version}.`,
    );
  try {
    const file = executableFor(target);
    if (file === undefined) return incomplete();
    // pnpm can link global and project launchers into the same virtual store.
    // Preserve the entry path in argv[0] without changing user arguments or env.
    const child = spawn(file, args, { argv0: process.argv[1], stdio: "inherit", shell: false });
    child.once("error", () => {
      if (child.pid === undefined) void incomplete();
    });
    // Terminals broadcast Ctrl+C to the foreground group. Forward a directed
    // interruption only when the child does not share an interactive console.
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
      process.on(signal, () => {
        if (signal === "SIGINT" && process.stdin.isTTY) return;
        child.kill(signal);
      });
    }
    child.once("exit", (code, signal) => {
      if (signal && process.platform !== "win32") {
        process.removeAllListeners(signal);
        process.kill(process.pid, signal);
      } else {
        process.exitCode = code ?? (signal === "SIGINT" ? 130 : 1);
      }
    });
  } catch {
    return incomplete();
  }
};

await launch();
