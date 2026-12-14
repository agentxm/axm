import * as os from "node:os";
import * as nodePath from "node:path";
import * as nodeFs from "node:fs";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, afterEach, beforeEach, layer } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { type InstallMethodInputs, detectFromInputs } from "./install-method.js";

// -----------------------------------------------------------------------------
// Test helpers
// -----------------------------------------------------------------------------

const baseInputs: InstallMethodInputs = {
  execPath: "/usr/local/bin/bun",
  homeDir: "/Users/testuser",
  platform: "darwin",
};

// -----------------------------------------------------------------------------
// Priority 1: Script install
// -----------------------------------------------------------------------------

layer(NodeServices.layer, { excludeTestServices: true })("InstallMethod", (it) => {
  describe("Priority 1: Script install", () => {
    it.effect("matches Windows script paths case-insensitively", () =>
      Effect.gen(function* () {
        const result = yield* detectFromInputs({
          ...baseInputs,
          execPath: "C:\\USERS\\TESTUSER\\.AXM\\BIN\\AXM.EXE",
          homeDir: "c:\\users\\testuser",
          platform: "win32",
        });
        expect(result._tag).toBe("Script");
      }),
    );

    it.effect("matches extended-length Windows executable paths", () =>
      Effect.gen(function* () {
        const result = yield* detectFromInputs({
          ...baseInputs,
          execPath: "\\\\?\\C:\\Users\\testuser\\.axm\\bin\\axm.exe",
          homeDir: "C:\\Users\\testuser",
          platform: "win32",
        });
        expect(result._tag).toBe("Script");
      }),
    );

    it.effect("recognizes the launched script executable", () =>
      Effect.gen(function* () {
        const result = yield* detectFromInputs({
          ...baseInputs,
          execPath: "C:\\tools\\bun.exe",
          invocationPaths: ["C:\\Users\\testuser\\.axm\\bin\\axm.exe"],
          homeDir: "C:\\Users\\testuser",
          platform: "win32",
        });
        expect(result._tag).toBe("Script");
        if (result._tag === "Script") {
          expect(result.detectionSource).toBe("executable-path");
          expect(result.execPath).toBe("C:\\Users\\testuser\\.axm\\bin\\axm.exe");
        }
      }),
    );

    it.effect("matches canonical script paths when home uses an alias", () =>
      Effect.gen(function* () {
        const parent = nodeFs.mkdtempSync(nodePath.join(os.tmpdir(), "install-method-alias-"));
        const realHome = nodePath.join(parent, "real-home");
        const aliasedHome = nodePath.join(parent, "aliased-home");
        const executable = nodePath.join(realHome, ".axm", "bin", "axm");
        nodeFs.mkdirSync(nodePath.dirname(executable), { recursive: true });
        nodeFs.writeFileSync(executable, "");
        nodeFs.symlinkSync(realHome, aliasedHome, "dir");

        try {
          const result = yield* detectFromInputs({
            ...baseInputs,
            execPath: executable,
            homeDir: aliasedHome,
            platform: "linux",
          });
          expect(result._tag).toBe("Script");
          if (result._tag === "Script") {
            expect(result.detectionSource).toBe("resolved-executable-path");
          }
        } finally {
          nodeFs.rmSync(parent, { recursive: true, force: true });
        }
      }),
    );
  });

  // ---------------------------------------------------------------------------
  // Priority 2: Homebrew install
  // ---------------------------------------------------------------------------

  describe("Priority 2: Homebrew install", () => {
    it.effect("detects homebrew when realpath of execPath contains /Cellar/", () =>
      Effect.gen(function* () {
        // When realPath of a non-existent path fails, it falls back to the
        // original path via our catch. So providing an execPath that itself
        // contains /Cellar/ is sufficient for a unit test.
        const inputs: InstallMethodInputs = {
          ...baseInputs,
          execPath: "/opt/homebrew/Cellar/axm/1.0.0/bin/bun",
        };
        const result = yield* detectFromInputs(inputs);
        expect(result._tag).toBe("Homebrew");
        if (result._tag === "Homebrew") {
          expect(result.execPath).toBe("/opt/homebrew/Cellar/axm/1.0.0/bin/bun");
        }
      }),
    );
  });

  // ---------------------------------------------------------------------------
  // Priority 3: package-manager layout
  // ---------------------------------------------------------------------------

  describe("Priority 3: package-manager layout", () => {
    it.effect("keeps package paths ambiguous until the global manager confirms ownership", () =>
      Effect.gen(function* () {
        for (const directory of [
          "/project",
          "/cache/_npx/task",
          "/opt/pnpm/global/5",
          "/opt/yarn/global",
        ]) {
          const entry = directory + "/node_modules/axm.sh/dist/src/npm-launcher.js";
          const result = yield* detectFromInputs({
            ...baseInputs,
            execPath: "/shared/.pnpm/node_modules/@agentxm/axm-darwin-arm64/axm",
            invocationPaths: [entry],
          });
          expect(result).toMatchObject({
            _tag: "Unknown",
            reason: "ambiguous",
            launcher: { path: entry },
          });
        }
      }),
    );
  });

  // ---------------------------------------------------------------------------
  // Priority 4: Metadata file fallback
  // ---------------------------------------------------------------------------

  describe("Priority 4: Metadata file fallback", () => {
    let tempDir: string;

    beforeEach(() => {
      tempDir = nodeFs.mkdtempSync(nodePath.join(os.tmpdir(), "install-method-test-"));
      nodeFs.mkdirSync(nodePath.join(tempDir, ".axm"), { recursive: true });
    });

    afterEach(() => {
      nodeFs.rmSync(tempDir, { recursive: true, force: true });
    });

    it.effect("uses the executable path recorded by script metadata", () =>
      Effect.gen(function* () {
        const metaPath = nodePath.join(tempDir, ".axm", "install-meta.json");
        const installedExecutable = nodePath.join(tempDir, ".axm", "bin", "axm");
        nodeFs.writeFileSync(
          metaPath,
          JSON.stringify({
            schemaVersion: 2,
            method: "script",
            installedAt: "2026-01-15T08:30:00.000Z",
            executablePath: installedExecutable,
          }),
        );

        const result = yield* detectFromInputs({
          ...baseInputs,
          homeDir: tempDir,
          execPath: "/some/other/bin/bun",
        });
        expect(result._tag).toBe("Script");
        if (result._tag === "Script") {
          expect(result.execPath).toBe(installedExecutable);
          expect(result.managerOwnedExecutable).toBe(installedExecutable);
        }
      }),
    );

    it.effect("treats executable path and metadata disagreement as conflicting", () =>
      Effect.gen(function* () {
        const executable = nodePath.join(tempDir, ".axm", "bin", "axm");
        const metaPath = nodePath.join(tempDir, ".axm", "install-meta.json");
        nodeFs.writeFileSync(
          metaPath,
          JSON.stringify({
            schemaVersion: 2,
            method: "npm",
            installedAt: "2026-01-15T08:30:00.000Z",
          }),
        );
        const result = yield* detectFromInputs({
          ...baseInputs,
          homeDir: tempDir,
          execPath: executable,
        });
        expect(result._tag).toBe("Unknown");
        if (result._tag === "Unknown") {
          expect(result.reason).toBe("conflicting");
          expect(result.detectionSource).toBe("conflicting");
        }
      }),
    );

    it.effect("never uses a prior global installation to upgrade an npx command", () =>
      Effect.gen(function* () {
        nodeFs.writeFileSync(
          nodePath.join(tempDir, ".axm", "install-meta.json"),
          JSON.stringify({
            schemaVersion: 2,
            method: "script",
            executablePath: nodePath.join(tempDir, ".axm", "bin", "axm"),
          }),
        );
        expect(
          yield* detectFromInputs({
            ...baseInputs,
            homeDir: tempDir,
            execPath: "/cache/_npx/version/node_modules/@agentxm/axm-darwin-arm64/axm",
          }),
        ).toMatchObject({ _tag: "Unknown", reason: "ambiguous" });
      }),
    );
  });
});
