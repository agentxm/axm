import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";
import { makeDiagnostics, type Warning } from "../diagnostics.js";
import { makeMcpConfigScanner } from "./mcp-config.js";

const withNode = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.provide(NodeServices.layer));

describe("makeMcpConfigScanner", () => {
  it.effect("reads agent-native TOML according to the declared target format", () =>
    withNode(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const workspaceRoot = realpathSync(
          mkdtempSync(nodePath.join(tmpdir(), "axm-mcp-toml-scan-")),
        );
        try {
          mkdirSync(nodePath.join(workspaceRoot, ".codex"), { recursive: true });
          writeFileSync(
            nodePath.join(workspaceRoot, ".codex/config.toml"),
            ["[mcp_servers.context]", 'url = "https://example.test/mcp"', "enabled = true"].join(
              "\n",
            ),
          );

          const ref = yield* Ref.make<ReadonlyArray<Warning>>([]);
          const occurrences = yield* makeMcpConfigScanner({
            nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
            fs,
            path,
            workspaceRoot,
            scope: "project",
            diagnostics: makeDiagnostics(ref),
            agentRegistry: { codex: AGENT_DESCRIPTORS.codex },
          });

          expect(occurrences).toMatchObject([
            {
              surface: { _tag: "agent", agentId: "codex" },
              name: "context",
              contentLocation: nodePath.join(workspaceRoot, ".codex/config.toml"),
              config: { url: "https://example.test/mcp", enabled: true },
            },
          ]);
          expect(yield* Ref.get(ref)).toEqual([]);
        } finally {
          rmSync(workspaceRoot, { recursive: true, force: true });
        }
      }),
    ),
  );

  it.effect(
    "reports unterminated TOML and skips non-conforming names while scanning other agents",
    () =>
      withNode(
        Effect.scoped(
          Effect.gen(function* () {
            const fs = yield* FileSystem.FileSystem;
            const path = yield* Path.Path;
            const workspaceRoot = yield* fs
              .makeTempDirectoryScoped({ prefix: "axm-mcp-malformed-" })
              .pipe(Effect.flatMap(fs.realPath));
            const configPath = path.join(workspaceRoot, ".codex/config.toml");
            const content = "a=[1 #";
            yield* fs.makeDirectory(path.dirname(configPath), { recursive: true });
            yield* fs.writeFileString(configPath, content);
            yield* fs.writeFileString(
              path.join(workspaceRoot, ".mcp.json"),
              JSON.stringify({
                mcpServers: {
                  "valid-server": { command: "npx" },
                  // Not a valid extension name: skipped rather than failing the scan.
                  Invalid_Name: { command: "npx" },
                },
              }),
            );

            const warnings = yield* Ref.make<ReadonlyArray<Warning>>([]);
            const occurrences = yield* makeMcpConfigScanner({
              nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
              fs,
              path,
              workspaceRoot,
              scope: "project",
              diagnostics: makeDiagnostics(warnings),
              agentRegistry: {
                codex: AGENT_DESCRIPTORS.codex,
                "claude-code": AGENT_DESCRIPTORS["claude-code"],
              },
            });

            expect(occurrences.map((occurrence) => occurrence.name)).toEqual(["valid-server"]);
            expect(yield* Ref.get(warnings)).toMatchObject([
              { code: "scanner-parse", path: configPath },
            ]);
            expect(yield* fs.readFileString(configPath)).toBe(content);
          }),
        ),
      ),
  );
});
