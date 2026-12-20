import * as fs from "node:fs";
import * as path from "node:path";
import { createTempDir, runCommand } from "@agentxm/e2e-utils";
import * as Effect from "effect/Effect";
import { beforeAll, describe, expect, it } from "@effect/vitest";
import {
  powerShellInstallerArtifact,
  powerShellInstallerFixture,
} from "../test-support/powershell-installer-fixture.js";

export const executionBinding = {
  requirements: [
    "system/installability/native-installers-retry-release-downloads",
    "system/installability/native-installers-refuse-malformed-checksum-manifests",
  ],
  boundary: "process",
  rationale:
    "Windows PowerShell and PowerShell 7 each run the actual installer file on a Windows host against a local release server that answers server errors, a malformed manifest, or a CRLF manifest; exit status, the printed diagnostic, request counts, and readback of the install directory establish the outcome. The served artifact is a native executable that answers only --version, so product startup remains in the installed-product lane.",
} as const;

const version = "1.2.3";

// Windows PowerShell compiles a .NET Framework console executable that starts
// on its own; PowerShell 7 would emit an assembly that needs a runtime host.
const compile = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
public class AxmVersionFixture {
  public static int Main(string[] args) {
    if (args.Length == 1 && args[0] == "--version") {
      System.Console.WriteLine("${version}");
      return 0;
    }
    return 64;
  }
}
'@ -OutputAssembly $env:AXM_TEST_FIXTURE_EXE -OutputType ConsoleApplication
`;

let executable: Buffer;

beforeAll(async () => {
  expect(process.platform).toBe("win32");
  const workspace = createTempDir("axm-installer-artifact-");
  try {
    const script = path.join(workspace.path, "compile.ps1");
    const output = path.join(workspace.path, "fixture.exe");
    fs.writeFileSync(script, compile);
    const compiled = await runCommand(
      "powershell",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script],
      { cwd: workspace.path, env: { AXM_TEST_FIXTURE_EXE: output } },
    );
    expect(compiled.exitCode, compiled.stdout + compiled.stderr).toBe(0);
    const probe = await runCommand(output, ["--version"], { cwd: workspace.path });
    expect(probe, "the served artifact must start on its own").toMatchObject({
      exitCode: 0,
      stdout: version,
    });
    executable = fs.readFileSync(output);
  } finally {
    workspace.cleanup();
  }
  // A cold Windows PowerShell start plus the C# compile exceeds the default hook budget.
}, 120_000);

const withFixture = <A>(
  use: (fixture: Effect.Success<ReturnType<typeof powerShellInstallerFixture>>) => Effect.Effect<A>,
) => powerShellInstallerFixture(executable, version).pipe(Effect.flatMap(use), Effect.scoped);

// `powershell` is Windows PowerShell 5.1, the host `install.cmd` and a default
// Windows terminal use; `pwsh` is PowerShell 7. Their web cmdlets differ.
for (const shell of ["powershell", "pwsh"])
  describe(`Windows installer downloads under ${shell}`, () => {
    it.live("completes installation after transient download failures", () =>
      withFixture((fixture) =>
        Effect.gen(function* () {
          const result = yield* fixture.install(shell, {
            artifactFailures: 2,
            manifestFailures: 1,
          });
          expect(result.exitCode, result.output).toBe(0);
          expect(result.output).toContain("Download failed; retrying AXM release asset (1/3)...");
          expect(result.output).toContain("Download failed; retrying AXM release asset (2/3)...");
          expect(result.output).toContain(`Installed AXM ${version} to`);
          expect(result).toMatchObject({ artifactRequests: 3, manifestRequests: 2 });
          expect(result.installDirectoryEntries).toEqual(["axm.exe"]);
          expect(fs.readFileSync(fixture.installedExecutable)).toEqual(executable);
        }),
      ),
    );

    it.live("stops after exactly three attempts and keeps the installed AXM", () =>
      withFixture((fixture) =>
        Effect.gen(function* () {
          const initial = yield* fixture.install(shell);
          expect(initial.exitCode, initial.output).toBe(0);

          const result = yield* fixture.install(shell, { artifactFailures: Infinity });
          expect(result.exitCode, result.output).toBe(1);
          expect(result.output).toContain(
            `Error: Failed to download ${powerShellInstallerArtifact} from ${fixture.baseUrl}: `,
          );
          expect(result).toMatchObject({ artifactRequests: 3, manifestRequests: 0 });
          expect(result.installDirectoryEntries).toEqual(["axm.exe"]);
          expect(fs.readFileSync(fixture.installedExecutable)).toEqual(executable);

          const manifest = yield* fixture.install(shell, { manifestFailures: Infinity });
          expect(manifest.exitCode, manifest.output).toBe(1);
          expect(manifest.output).toContain(
            `Error: Failed to download SHA256SUMS from ${fixture.baseUrl}: `,
          );
          expect(manifest).toMatchObject({ artifactRequests: 1, manifestRequests: 3 });
          expect(manifest.installDirectoryEntries).toEqual(["axm.exe"]);
          expect(fs.readFileSync(fixture.installedExecutable)).toEqual(executable);
        }),
      ),
    );

    it.live("refuses malformed manifests before and after an installation", () =>
      withFixture((fixture) =>
        Effect.gen(function* () {
          // Get-Content and -match would accept the last three; install.sh refuses them.
          const otherEntry = (entry: string) => `${entry}\nnot-a-digest  axm-other\n`;
          const malformed = [
            otherEntry,
            (entry: string) => `\uFEFF${entry}\n`,
            (entry: string) => `${entry}\r${"0".repeat(64)}  axm-other\r`,
            (entry: string) => `${entry.slice(0, 64).toUpperCase()}${entry.slice(64)}\n`,
          ];
          for (const manifest of malformed) {
            const fresh = yield* fixture.install(shell, { manifest });
            expect(fresh.exitCode, fresh.output).toBe(1);
            expect(fresh.output).toContain("Error: SHA256SUMS contains a malformed entry.");
            expect(fresh.installDirectoryEntries).toEqual([]);
          }

          const initial = yield* fixture.install(shell);
          expect(initial.exitCode, initial.output).toBe(0);
          const result = yield* fixture.install(shell, { manifest: otherEntry });
          expect(result.exitCode, result.output).toBe(1);
          expect(result.output).toContain("Error: SHA256SUMS contains a malformed entry.");
          expect(result.installDirectoryEntries).toEqual(["axm.exe"]);
          expect(fs.readFileSync(fixture.installedExecutable)).toEqual(executable);
        }),
      ),
    );

    it.live("installs from a manifest with CRLF line endings", () =>
      withFixture((fixture) =>
        Effect.gen(function* () {
          const result = yield* fixture.install(shell, {
            manifest: (entry) => `${entry}\r\n${"0".repeat(64)}  axm-other\r\n`,
          });
          expect(result.exitCode, result.output).toBe(0);
          expect(result.installDirectoryEntries).toEqual(["axm.exe"]);
          expect(fs.readFileSync(fixture.installedExecutable)).toEqual(executable);
        }),
      ),
    );
  });
