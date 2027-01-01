import { layerScopedTempDirectories } from "@agentxm/test-support";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach, beforeEach } from "vitest";

import { writeWorkspaceFiles } from "../../test-support/test-stubs.js";
import { makeWorkspaceLifecycleTestContext } from "../../test-support/test-helpers.js";
import { handleMcpsAdopt } from "./adopt.js";

describe("mcps adopt output", () => {
  let tempDir: string;
  let originalCwd: string;
  let originalHome: string | undefined;

  beforeEach(() => {
    originalCwd = process.cwd();
    originalHome = process.env["HOME"];
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcps-import-test-"));
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    if (originalHome === undefined) {
      delete process.env["HOME"];
    } else {
      process.env["HOME"] = originalHome;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("adopts a home-relative YAML target in user scope", () => {
    const homeDir = path.join(tempDir, "home");
    process.env["HOME"] = homeDir;
    writeWorkspaceFiles(path.join(homeDir, ".axm"), { scope: "user", agents: ["hermes"] });
    fs.mkdirSync(path.join(homeDir, ".hermes"), { recursive: true });
    fs.writeFileSync(
      path.join(homeDir, ".hermes", "config.yaml"),
      "mcp_servers:\n  demo:\n    enabled: true\n    command: node\n    args: [server.js]\n",
    );
    const { provide, rendererState } = makeWorkspaceLifecycleTestContext({
      machine: true,
      wsOptions: { scope: "user", projectRoot: tempDir },
    });

    return provide(
      Effect.gen(function* () {
        yield* handleMcpsAdopt({ preview: false });

        expect(rendererState.results[0]).toMatchObject({
          result: { adoptions: { adopted: 1, skipped: 0, conflicting: 0 } },
          suggestions: [{ cmd: expect.stringMatching(/^axm mcps show .*demo$/u) }],
        });
        expect(fs.existsSync(path.join(tempDir, ".hermes", "config.yaml"))).toBe(false);
      }),
    );
  });

  it.effect("refuses unsupported native fields without exposing their values", () => {
    writeWorkspaceFiles(path.join(tempDir, ".axm"));
    fs.writeFileSync(
      path.join(tempDir, "axm.json"),
      JSON.stringify({ agents: ["codex"], mcpServers: {} }),
    );
    fs.mkdirSync(path.join(tempDir, ".codex"), { recursive: true });
    fs.writeFileSync(
      path.join(tempDir, ".codex", "config.toml"),
      '[mcp_servers.demo]\ncommand = "node"\nsecret = "private-value"\n',
    );
    const { provide, rendererState } = makeWorkspaceLifecycleTestContext({ machine: true });

    return provide(
      Effect.gen(function* () {
        yield* handleMcpsAdopt({ preview: false });

        expect(rendererState.results[0]).toMatchObject({
          outcome: "blocked",
          result: { adoptions: { adopted: 0, skipped: 0, conflicting: 1 } },
        });
        expect(JSON.stringify(rendererState.results[0])).not.toContain("private-value");
      }),
    );
  });

  it.effect(
    "reports conflicts before confirmation without exposing secrets or mutating files",
    () => {
      writeWorkspaceFiles(path.join(tempDir, ".axm"));
      fs.writeFileSync(
        path.join(tempDir, "axm.json"),
        JSON.stringify({ agents: ["claude-code", "cursor"], mcpServers: {} }),
      );
      fs.mkdirSync(path.join(tempDir, ".cursor"), { recursive: true });
      const workspaceConfig = JSON.stringify({
        mcpServers: {
          demo: { command: "node", args: ["one.js"], env: { TOKEN: "first-secret" } },
        },
      });
      const cursorConfig = JSON.stringify({
        mcpServers: {
          demo: { command: "node", args: ["two.js"], env: { TOKEN: "second-secret" } },
        },
      });
      fs.writeFileSync(path.join(tempDir, ".mcp.json"), workspaceConfig);
      fs.writeFileSync(path.join(tempDir, ".cursor", "mcp.json"), cursorConfig);
      const { provide, promptState, rendererState } = makeWorkspaceLifecycleTestContext({
        machine: true,
      });

      return provide(
        Effect.gen(function* () {
          yield* handleMcpsAdopt({ preview: false });

          expect(promptState.confirmCalls).toEqual([]);
          expect(rendererState.results[0]).toMatchObject({
            outcome: "blocked",
            result: {
              blocking: { class: "precondition-unmet" },
              adoptions: { adopted: 0, skipped: 0, conflicting: 1 },
            },
          });
          expect(JSON.stringify(rendererState.results[0])).not.toContain("first-secret");
          expect(JSON.stringify(rendererState.results[0])).not.toContain("second-secret");
          expect(fs.readFileSync(path.join(tempDir, ".mcp.json"), "utf8")).toBe(workspaceConfig);
          expect(fs.readFileSync(path.join(tempDir, ".cursor", "mcp.json"), "utf8")).toBe(
            cursorConfig,
          );
        }),
      );
    },
  );

  it.effect("rolls back settings and prior native config writes when any adoption fails", () => {
    writeWorkspaceFiles(path.join(tempDir, ".axm"));
    const originalSettings = JSON.stringify({
      agents: ["claude-code", "cursor"],
      mcpServers: {},
    });
    fs.writeFileSync(path.join(tempDir, "axm.json"), originalSettings);
    fs.mkdirSync(path.join(tempDir, ".cursor"), { recursive: true });
    const workspaceConfig = JSON.stringify({
      mcpServers: { zebra: { command: "node", args: ["zebra.js"] } },
    });
    const cursorConfig = JSON.stringify({
      mcpServers: { alpha: { command: "node", args: ["alpha.js"] } },
    });
    fs.writeFileSync(path.join(tempDir, ".mcp.json"), workspaceConfig);
    fs.writeFileSync(path.join(tempDir, ".cursor", "mcp.json"), cursorConfig);
    const { provide, rendererState } = makeWorkspaceLifecycleTestContext({
      machine: true,
      fileSystemLayer: layerScopedTempDirectories,
    });

    return provide(
      Effect.gen(function* () {
        // The Cursor MCP configuration is read-only, so the adoption write it
        // must make cannot land: a real failure of the import transaction.
        fs.chmodSync(path.join(tempDir, ".cursor", "mcp.json"), 0o444);

        yield* handleMcpsAdopt({ preview: false });

        expect(rendererState.results[0]).toMatchObject({
          outcome: "failed",
          result: { adoptions: { adopted: 0, conflicting: 0 } },
        });
        expect(fs.readFileSync(path.join(tempDir, "axm.json"), "utf8")).toBe(originalSettings);
        expect(fs.readFileSync(path.join(tempDir, ".mcp.json"), "utf8")).toBe(workspaceConfig);
        expect(fs.readFileSync(path.join(tempDir, ".cursor", "mcp.json"), "utf8")).toBe(
          cursorConfig,
        );
      }),
    );
  });
});
