import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as PlatformError from "effect/PlatformError";
import * as Result from "effect/Result";
import { parse as parseToml } from "smol-toml";
import type { McpConfigTarget } from "@agentxm/extension-model/unstable/agent-capabilities";
import * as Layer from "effect/Layer";
import { makeRecordingNativeWriteAuthority, NativeWriteAuthorityPermissive } from "../testing.js";
import {
  removeAgentMcpConfigs,
  retireAgentMcpConfig,
  writeAgentMcpConfig,
} from "./config-writer.js";

const withNode = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.provide(Layer.merge(NodeServices.layer, NativeWriteAuthorityPermissive)));

const withFailingConfigWrite = <A, E, R>(effect: Effect.Effect<A, E, R>, configPath: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const failingFs = {
      ...fs,
      writeFileString: (path, data, options) =>
        path === configPath
          ? Effect.fail(
              PlatformError.systemError({
                _tag: "PermissionDenied",
                module: "FileSystem",
                method: "writeFileString",
                pathOrDescriptor: path,
              }),
            )
          : fs.writeFileString(path, data, options),
    } satisfies FileSystem.FileSystem;
    return yield* effect.pipe(Effect.provideService(FileSystem.FileSystem, failingFs));
  }).pipe(Effect.provide(Layer.merge(NodeServices.layer, NativeWriteAuthorityPermissive)));

describe("agent MCP config writer", () => {
  const retirement = (workspaceRoot: string, target: McpConfigTarget) =>
    retireAgentMcpConfig({
      workspaceRoot,
      serverName: "context",
      serversPath: ["mcpServers"] as const,
      target,
      adoption: {
        filePath: nodePath.resolve(workspaceRoot, target.path),
        expectedEntry: { command: "node" },
      },
    });

  it.effect("retires only the converted JSONC entry and records the native write", () =>
    Effect.gen(function* () {
      const workspaceRoot = mkdtempSync(nodePath.join(tmpdir(), "axm-mcp-retire-jsonc-"));
      try {
        const configPath = nodePath.join(workspaceRoot, "agent.jsonc");
        writeFileSync(
          configPath,
          '{\n  // keep this comment\n  "mcpServers": { "context": { "command": "node" }, "other": { "command": "other" } },\n  "unrelated": true\n}\n',
        );
        const target: McpConfigTarget = {
          scope: "project",
          path: "agent.jsonc",
          format: "jsonc",
          attribution: "agent",
        };
        const recording = yield* makeRecordingNativeWriteAuthority;

        yield* retirement(workspaceRoot, target).pipe(
          Effect.provide(Layer.merge(NodeServices.layer, recording.layer)),
        );

        const raw = readFileSync(configPath, "utf8");
        expect(raw).toContain("// keep this comment");
        expect(raw).toContain('"other"');
        expect(raw).toContain('"unrelated": true');
        expect(raw).not.toContain('"context"');
        expect(yield* recording.observed).toEqual({
          protectedPaths: [configPath],
          records: [{ path: configPath, change: "modified" }],
        });
      } finally {
        rmSync(workspaceRoot, { recursive: true, force: true });
      }
    }),
  );

  it.effect("updates JSONC config while preserving its comments", () =>
    withNode(
      Effect.gen(function* () {
        const workspaceRoot = mkdtempSync(nodePath.join(tmpdir(), "axm-mcp-jsonc-"));
        try {
          const configPath = nodePath.join(workspaceRoot, "agent.jsonc");
          writeFileSync(configPath, '{\n  // keep this\n  "mcpServers": {}\n}\n');

          yield* writeAgentMcpConfig({
            workspaceRoot,
            serverName: "context",
            serversPath: ["mcpServers"] as const,
            target: {
              scope: "project",
              path: "agent.jsonc",
              format: "jsonc",
              attribution: "agent",
            },
            entry: { command: "npx" },
          });

          const raw = readFileSync(configPath, "utf8");
          expect(raw).toContain("// keep this");
          expect(raw).toContain('"context"');
        } finally {
          rmSync(workspaceRoot, { recursive: true, force: true });
        }
      }),
    ),
  );

  it.effect("serializes concurrent writes to the same config file (no dropped servers)", () =>
    withNode(
      Effect.gen(function* () {
        const workspaceRoot = mkdtempSync(nodePath.join(tmpdir(), "axm-mcp-concurrent-"));
        try {
          const configPath = nodePath.join(workspaceRoot, "agent.json");
          writeFileSync(configPath, '{\n  "mcpServers": {}\n}\n');

          const serverNames = ["alpha", "beta", "gamma", "delta", "epsilon"];
          // Fire all writes concurrently against the same file. Without per-file
          // serialization each read-modify-write reads the same empty state and
          // clobbers the others (last-write-wins), dropping servers.
          yield* Effect.all(
            serverNames.map((serverName) =>
              writeAgentMcpConfig({
                workspaceRoot,
                serverName,
                serversPath: ["mcpServers"] as const,
                target: {
                  scope: "project",
                  path: "agent.json",
                  format: "json",
                  attribution: "agent",
                },
                entry: { command: "npx", args: [`@acme/${serverName}`], enabled: true },
              }),
            ),
            { concurrency: "unbounded" },
          );

          const parsed: unknown = JSON.parse(readFileSync(configPath, "utf8"));
          const mcpServers =
            typeof parsed === "object" && parsed !== null && "mcpServers" in parsed
              ? parsed.mcpServers
              : undefined;
          const servers =
            typeof mcpServers === "object" && mcpServers !== null ? Object.keys(mcpServers) : [];
          expect(servers.sort()).toEqual([...serverNames].sort());
        } finally {
          rmSync(workspaceRoot, { recursive: true, force: true });
        }
      }),
    ),
  );

  it.effect("disables only the named managed TOML server", () =>
    withNode(
      Effect.gen(function* () {
        const workspaceRoot = mkdtempSync(nodePath.join(tmpdir(), "axm-mcp-toml-disable-"));
        try {
          const target = {
            scope: "project",
            path: "agent.toml",
            format: "toml",
            attribution: "agent",
          } as const;

          for (const serverName of ["alpha", "beta"]) {
            yield* writeAgentMcpConfig({
              workspaceRoot,
              serverName,
              serversPath: ["mcp_servers"] as const,
              target,
              entry: { enabled: true, command: "npx" },
            });
          }

          yield* removeAgentMcpConfigs({
            workspaceRoot,
            serverNames: ["beta"],
            serversPath: ["mcp_servers"] as const,
            target,
            activationField: {
              required: { name: "enabled", enabled: true, disabled: false },
              accepted: [{ name: "enabled", enabled: true, disabled: false }],
            },
            disableOnly: true,
          });

          expect(
            parseToml(readFileSync(nodePath.join(workspaceRoot, target.path), "utf8")),
          ).toMatchObject({
            mcp_servers: {
              alpha: { enabled: true },
              beta: { enabled: false },
            },
          });
        } finally {
          rmSync(workspaceRoot, { recursive: true, force: true });
        }
      }),
    ),
  );

  it.effect("reports malformed JSONC as a validation failure without overwriting it", () =>
    withNode(
      Effect.gen(function* () {
        const workspaceRoot = mkdtempSync(nodePath.join(tmpdir(), "axm-mcp-invalid-jsonc-"));
        try {
          const configPath = nodePath.join(workspaceRoot, "agent.jsonc");
          const invalidConfig = "{ invalid jsonc";
          writeFileSync(configPath, invalidConfig);

          const error = yield* writeAgentMcpConfig({
            workspaceRoot,
            serverName: "context",
            serversPath: ["mcpServers"] as const,
            target: {
              scope: "project",
              path: "agent.jsonc",
              format: "jsonc",
              attribution: "agent",
            },
            entry: { command: "npx" },
          }).pipe(Effect.flip);

          expect(error._tag).toBe("McpConfigInvalid");
          expect(readFileSync(configPath, "utf8")).toBe(invalidConfig);
        } finally {
          rmSync(workspaceRoot, { recursive: true, force: true });
        }
      }),
    ),
  );

  it.effect("retains a temporary backup path when a changed config write fails", () =>
    Effect.gen(function* () {
      const workspaceRoot = mkdtempSync(nodePath.join(tmpdir(), "axm-mcp-failed-write-"));
      try {
        const configPath = nodePath.join(workspaceRoot, "agent.json");
        const original = '{\n  "mcpServers": {}\n}\n';
        writeFileSync(configPath, original);

        const result = yield* withFailingConfigWrite(
          writeAgentMcpConfig({
            workspaceRoot,
            serverName: "context",
            serversPath: ["mcpServers"] as const,
            target: { scope: "project", path: "agent.json", format: "json", attribution: "agent" },
            entry: { command: "npx" },
          }).pipe(Effect.result),
          configPath,
        );

        expect(Result.isFailure(result)).toBe(true);
        if (Result.isFailure(result) && result.failure._tag === "WriteBackupRetained") {
          const backupPath: string | undefined = result.failure.backupPath;
          expect(backupPath).toBeDefined();
          if (backupPath !== undefined) expect(readFileSync(backupPath, "utf8")).toBe(original);
        }
        expect(readFileSync(configPath, "utf8")).toBe(original);
      } finally {
        rmSync(workspaceRoot, { recursive: true, force: true });
      }
    }),
  );
});
