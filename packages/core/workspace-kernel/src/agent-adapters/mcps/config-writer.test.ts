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
import { NativeWriteAuthority } from "../native-write-authority.js";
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
  it.effect(
    "previews an MCP removal without acquiring a publication lock and reopens the live file on apply",
    () =>
      withNode(
        Effect.scoped(
          Effect.gen(function* () {
            const fs = yield* FileSystem.FileSystem;
            const root = yield* fs.makeTempDirectoryScoped();
            const file = nodePath.join(root, ".mcp.json");
            const initial = '{"servers":{"chosen":{"command":"first"}}}';
            yield* fs.writeFileString(file, initial);
            const base = yield* NativeWriteAuthority;
            const locks: string[] = [];
            const counted = NativeWriteAuthority.of({
              ...base,
              withExclusiveWrite: (target, body) =>
                Effect.suspend(() => {
                  locks.push(target);
                  return base.withExclusiveWrite(target, body);
                }),
            });
            const run = (dryRun: boolean) =>
              removeAgentMcpConfigs({
                workspaceRoot: root,
                target: {
                  scope: "project",
                  path: ".mcp.json",
                  format: "json",
                  attribution: "agent",
                },
                serverNames: ["chosen"],
                serversPath: ["servers"],
                activationField: { required: null, accepted: [null] },
                disableOnly: false,
                dryRun,
              }).pipe(Effect.provideService(NativeWriteAuthority, counted));
            const preview = yield* run(true);
            expect(preview.targets).toHaveLength(1);
            expect(locks).toEqual([]);
            expect(yield* fs.readFileString(file)).toBe(initial);
            yield* fs.writeFileString(
              file,
              '{"servers":{"chosen":{"command":"second"},"other":{"command":"preserve"}}}',
            );
            yield* run(false);
            expect(locks).toHaveLength(1);
            const applied = yield* fs.readFileString(file);
            expect(applied).toContain("preserve");
            expect(applied).not.toContain("chosen");
          }),
        ),
      ),
  );

  it.effect(
    "a grouped MCP withdrawal checks an identical declaration once and rejects a different authority or redirected alias",
    () =>
      withNode(
        Effect.scoped(
          Effect.gen(function* () {
            const fs = yield* FileSystem.FileSystem;
            const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
            const file = nodePath.join(root, ".mcp.json");
            const alias = nodePath.join(root, "alternate.json");
            const foreign = nodePath.join(root, "foreign.json");
            const restricted = nodePath.join(root, "restricted");
            yield* fs.makeDirectory(restricted);
            const raw = '{"servers":{"keep":{"command":"kept"}}}';
            yield* fs.writeFileString(file, raw);
            yield* fs.writeFileString(foreign, raw);
            yield* fs.symlink(file, alias);
            const declared: McpConfigTarget = {
              scope: "project",
              path: ".mcp.json",
              format: "json",
              attribution: "agent",
            };
            const check = (routes: ReadonlyArray<McpConfigTarget>, redirect = false) =>
              Effect.gen(function* () {
                let hasRead = false;
                const lookups: string[] = [];
                const port: FileSystem.FileSystem = {
                  ...fs,
                  lstat: (target) =>
                    Effect.suspend(() => {
                      if (hasRead) lookups.push(target);
                      return fs.lstat(target);
                    }),
                  readFileString: (target, encoding) =>
                    fs.readFileString(target, encoding).pipe(
                      Effect.tap(() =>
                        Effect.gen(function* () {
                          if (target !== file || hasRead) return;
                          hasRead = true;
                          if (redirect) {
                            yield* fs.remove(alias);
                            yield* fs.symlink(foreign, alias);
                          }
                        }),
                      ),
                    ),
                };
                const result = yield* removeAgentMcpConfigs(
                  {
                    workspaceRoot: root,
                    target: declared,
                    serverNames: ["unconfigured"],
                    serversPath: ["servers"],
                    activationField: { required: null, accepted: [null] },
                    disableOnly: false,
                  },
                  { path: file, declaredTargets: routes },
                ).pipe(Effect.provideService(FileSystem.FileSystem, port), Effect.result);
                expect(hasRead).toBe(true);
                return { result, lookups };
              });
            const one = yield* check([declared]);
            const shared = yield* check([declared, { ...declared, format: "jsonc" }]);
            expect(one.result._tag).toBe("Success");
            expect(shared.result._tag).toBe("Success");
            expect(shared.lookups.filter((entry) => entry === file)).toEqual(
              one.lookups.filter((entry) => entry === file),
            );
            const alternate = { ...declared, path: alias };
            expect((yield* check([declared, alternate])).result._tag).toBe("Success");
            expect(
              (yield* check([declared, { ...declared, nativeRoot: restricted }])).result,
            ).toMatchObject({
              _tag: "Failure",
              failure: { _tag: "McpConfigInvalid" },
            });
            const redirected = yield* check([declared, alternate], true);
            expect(redirected.result).toMatchObject({
              _tag: "Failure",
              failure: { _tag: "McpConfigInvalid" },
            });
            expect(yield* fs.readFileString(file)).toBe(raw);
            expect(yield* fs.readFileString(foreign)).toBe(raw);
          }),
        ),
      ),
  );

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

  it.effect.each([
    {
      label: "table",
      text: '[mcp_servers.demo] # keep\r\n  enabled  = true # comment\r\ncommand = "tool"\r\n\r\n[other]\r\nkeep = 1\r\n',
    },
    { label: "dotted", text: 'mcp_servers.demo.enabled=true\nmcp_servers.demo.command = "tool"\n' },
    {
      label: "inline",
      text: 'mcp_servers = { demo = { enabled=true, command="tool" }, other = { command="keep" } }\n',
    },
  ])(
    "changes just the activation value in a $label entry and restores its exact bytes",
    ({ text }) =>
      withNode(
        Effect.scoped(
          Effect.gen(function* () {
            const fs = yield* FileSystem.FileSystem;
            const workspaceRoot = yield* fs.makeTempDirectoryScoped();
            const file = nodePath.join(workspaceRoot, "agent.toml");
            yield* fs.writeFileString(file, text);
            const config = {
              workspaceRoot,
              serverName: "demo",
              serversPath: ["mcp_servers"],
              target: {
                scope: "project",
                path: "agent.toml",
                format: "toml",
                attribution: "agent",
              },
            } as const;
            for (const enabled of [false, false, true, false, true]) {
              yield* writeAgentMcpConfig({ ...config, entry: { enabled, command: "tool" } });
              expect(yield* fs.readFileString(file)).toBe(text.replace("true", String(enabled)));
            }
          }),
        ),
      ),
  );

  it.effect(
    "replaces stale disabled TOML in place and removes its syntax without disturbing neighbors",
    () =>
      withNode(
        Effect.scoped(
          Effect.gen(function* () {
            const fs = yield* FileSystem.FileSystem;
            const workspaceRoot = yield* fs.makeTempDirectoryScoped();
            const file = nodePath.join(workspaceRoot, "agent.toml");
            const config = {
              workspaceRoot,
              serversPath: ["mcp_servers"],
              target: {
                scope: "project",
                path: "agent.toml",
                format: "toml",
                attribution: "agent",
              },
            } as const;
            const before = '# user\r\nmodel = "keep"\r\n\r\n';
            const after = '\r\n[mcp_servers.sibling]\r\ncommand="keep"\r\n';
            yield* fs.writeFileString(
              file,
              before +
                '[mcp_servers.demo] # selected\r\nenabled=false\r\ncommand="old"\r\n# remember\r\n\r\n[mcp_servers.demo.env]\r\nOLD="unused"\r\n' +
                after,
            );
            const entry = {
              enabled: true,
              url: "https://example.test/mcp",
              http_headers: { "X-Test": "ok" },
            };
            yield* writeAgentMcpConfig({ ...config, serverName: "demo", entry });
            const output = yield* fs.readFileString(file);
            expect(output.startsWith(before)).toBe(true);
            expect(output.endsWith(after)).toBe(true);
            expect(output).toContain("# selected\r\n");
            expect(output).toContain("# remember\r\n");
            expect(output.replaceAll("\r\n", "")).not.toContain("\n");
            expect(parseToml(output)).toEqual({
              model: "keep",
              mcp_servers: { demo: entry, sibling: { command: "keep" } },
            });
            yield* removeAgentMcpConfigs({
              ...config,
              serverNames: ["demo"],
              activationField: { required: null, accepted: [null] },
              disableOnly: false,
            });
            expect(yield* fs.readFileString(file)).toBe(
              before + "# selected\r\n# remember\r\n\r\n" + after,
            );
          }),
        ),
      ),
  );

  it.effect("removes a generated entry including its nested tables without leaving a line", () =>
    withNode(
      Effect.scoped(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const workspaceRoot = yield* fs.makeTempDirectoryScoped();
          const config = {
            workspaceRoot,
            serversPath: ["mcp_servers"],
            target: { scope: "project", path: "agent.toml", format: "toml", attribution: "agent" },
          } as const;
          yield* writeAgentMcpConfig({
            ...config,
            serverName: "demo",
            entry: { command: "tool", env: { MODE: "ok" } },
          });
          yield* removeAgentMcpConfigs({
            ...config,
            serverNames: ["demo"],
            activationField: { required: null, accepted: [null] },
            disableOnly: false,
          });
          expect(yield* fs.readFileString(nodePath.join(workspaceRoot, "agent.toml"))).toBe("");
        }),
      ),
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
