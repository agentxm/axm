import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as http from "node:http";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { createTempDir, runCommand } from "@agentxm/e2e-utils";
import { httpFixture } from "@agentxm/test-support/http-fixture";
import * as Effect from "effect/Effect";

const installer = fileURLToPath(new URL("../../../cli/site-content/install.ps1", import.meta.url));

/** The installer selects this artifact on every Windows architecture it supports. */
export const powerShellInstallerArtifact = "axm-windows-x64.exe";

interface ReleaseResponses {
  /** Server errors answered before the artifact bytes; `Infinity` never recovers. */
  readonly artifactFailures?: number;
  /** Server errors answered before the checksum manifest. */
  readonly manifestFailures?: number;
  /** Manifest body for the artifact's entry line; defaults to that line ending in LF. */
  readonly manifest?: (entry: string) => string;
}

/**
 * Serves one release to the actual PowerShell installer and runs it with every
 * location it honours redirected into a temporary user home, so the host's
 * profile, PATH and existing AXM are never read as install state or modified.
 */
export const powerShellInstallerFixture = (executable: Buffer, version: string) =>
  Effect.gen(function* () {
    const home = yield* Effect.acquireRelease(
      Effect.sync(() => createTempDir("axm powershell installer ")),
      (directory) => Effect.sync(directory.cleanup),
    );
    const entry = `${createHash("sha256").update(executable).digest("hex")}  ${powerShellInstallerArtifact}`;
    let responses: ReleaseResponses = {};
    let artifactFailures = 0;
    let manifestFailures = 0;
    let requests: string[] = [];
    const unavailable = (response: http.ServerResponse) => {
      response.statusCode = 503;
      response.end("Temporary fixture failure");
    };
    const server = http.createServer((request, response) => {
      const name = (request.url ?? "/").split("/").at(-1) ?? "";
      requests.push(name);
      if (name === powerShellInstallerArtifact) {
        if (artifactFailures > 0) {
          artifactFailures -= 1;
          unavailable(response);
        } else response.end(executable);
      } else if (name === "SHA256SUMS") {
        if (manifestFailures > 0) {
          manifestFailures -= 1;
          unavailable(response);
        } else response.end((responses.manifest ?? ((line) => `${line}\n`))(entry));
      } else {
        response.statusCode = 404;
        response.end("Unknown fixture artifact");
      }
    });
    const baseUrl = `${yield* httpFixture(server)}/release`;
    const installDirectory = path.join(home.path, ".axm", "bin");
    return {
      baseUrl,
      installDirectory,
      installedExecutable: path.join(installDirectory, "axm.exe"),
      /** Runs the installer file under one PowerShell host against the given responses. */
      install: (shell: string, next: ReleaseResponses = {}) =>
        Effect.promise(async () => {
          responses = next;
          artifactFailures = next.artifactFailures ?? 0;
          manifestFailures = next.manifestFailures ?? 0;
          requests = [];
          const result = await runCommand(
            shell,
            ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", installer],
            {
              cwd: home.path,
              env: {
                AXM_USER_HOME: home.path,
                AXM_INSTALL_DIR: "",
                AXM_INSTALL_VERSION: version,
                AXM_INSTALL_BASE_URL: baseUrl,
                AXM_INSTALL_ENTRYPOINT: "",
                NO_PROXY: "127.0.0.1,localhost",
                no_proxy: "127.0.0.1,localhost",
              },
            },
          );
          return {
            exitCode: result.exitCode,
            output: result.stdout + result.stderr,
            artifactRequests: requests.filter((name) => name === powerShellInstallerArtifact)
              .length,
            manifestRequests: requests.filter((name) => name === "SHA256SUMS").length,
            installDirectoryEntries: fs.existsSync(installDirectory)
              ? fs.readdirSync(installDirectory).sort()
              : [],
          };
        }),
    };
  });
