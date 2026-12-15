import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import {
  configuredMcpCapability,
  declaredMcpWriterTargets,
  resolveSharedMcpTarget,
  syncInlineMcpServerToAgents,
  removeAgentMcpConfigs,
  decodeJsonMcpConfig,
  readNativeMcpValues,
  validateAgentMcpConfigWrite,
  validateInlineMcpServerTargets,
  writeAgentMcpConfig,
} from "../index.js";
import { makeRecordingNativeWriteAuthority } from "../testing.js";

export const specification = defineSpecification({
  requirement: "workspace/mcps/shared-native-writes-require-compatible-authority",
  title: "Shared MCP declarations authorize entries under compatible readers",
  statement:
    "AXM shall write each physical MCP file once only when its complete format, declared servers-container path, and rendered entry satisfy the configured applicable native readers, with other catalog readers reported only as potential readers, and a validated declaration authorizes creation or complete replacement of its named entry independently of native ownership metadata; compatible aliases of the same interpreted container shall remain one declaration on repetition, while alias escapes and stale import candidates shall leave native files unchanged. For Antigravity, AXM shall preserve explicit working directories, write Streamable HTTP using the canonical endpoint field and refuse legacy SSE or replacement that could lose native options.",
  class: "functional",
  role: "supporting",
  goals: ["agent-interoperability", "workspace-intent-fidelity", "safe-repetition"],
  boundary: "platform",
  boundaryRationale:
    "Temporary native files and symbolic links expose physical sharing, unowned entries, and stale adoption.",
  methods: ["example", "decision-table"],
  derivedFrom: ["cli/mcps/projects-to-every-configured-agent"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const managedEntry = {
  command: "node",
};

describe("authority at shared MCP files", () => {
  for (const scope of ["project", "user"] as const) {
    for (const transport of ["streamable-http", "stdio"] as const) {
      it.effect(`shares one Antigravity ${transport} entry in ${scope} scope`, () =>
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
          const file = path.join(
            root,
            scope === "project" ? ".agents" : ".gemini/config",
            "mcp_config.json",
          );
          yield* fs.makeDirectory(path.dirname(file), { recursive: true });
          const personal = { command: "keep", enabledTools: ["read"] };
          yield* fs.writeFileString(file, JSON.stringify({ mcpServers: { personal } }));
          const authority = yield* makeRecordingNativeWriteAuthority;
          const url = "https://example.test/mcp";
          const write = syncInlineMcpServerToAgents(["antigravity", "antigravity-cli"], {
            nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
            workspaceRoot: root,
            scope,
            serverName: "context",
            entry: {
              kind: "inline",
              enabled: true,
              connection:
                transport === "stdio"
                  ? { transport, command: "node", env: {}, cwd: { base: "absolute", path: root } }
                  : { transport, url, headers: {} },
            },
          }).pipe(Effect.provide(authority.layer));
          const result = yield* write;
          expect(result.map((outcome) => outcome._tag)).toEqual(["success", "success"]);
          for (const outcome of result)
            expect(outcome.targets?.[0]?.nativeLocation?.address).toEqual({
              kind: "key-path",
              path: file,
              keys: ["mcpServers", "context"],
            });
          yield* write;
          expect((yield* authority.observed).records).toHaveLength(1);
          expect(
            yield* readNativeMcpValues({
              configPath: file,
              raw: yield* fs.readFileString(file),
              format: "json",
              serversPath: ["mcpServers"],
            }),
          ).toEqual({
            personal,
            context:
              transport === "stdio"
                ? { command: "node", cwd: root, disabled: false }
                : { serverUrl: url, disabled: false },
          });
        }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
      );
    }
  }

  it.effect("refuses a destructive Antigravity replacement before either reader writes", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.makeDirectory(`${root}/.agents`);
      const file = `${root}/.agents/mcp_config.json`;
      const authority = yield* makeRecordingNativeWriteAuthority;
      const url = "https://example.test/mcp";
      for (const [transport, context] of [
        ["sse", { url }],
        ["streamable-http", { url, enabledTools: ["read"] }],
        ["streamable-http", { serverUrl: url, timeoutSeconds: 12 }],
        ["streamable-http", { url, serverUrl: url }],
        ["streamable-http", { url, type: "sse" }],
      ] as const) {
        const raw = JSON.stringify({ mcpServers: { context } });
        yield* fs.writeFileString(file, raw);
        const ids = ["antigravity", "antigravity-cli"];
        const args = {
          workspaceRoot: root,
          nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
          serverName: "context",
          entry: {
            kind: "inline" as const,
            enabled: true,
            connection: { transport, url, headers: {} },
          },
        };
        expect((yield* validateInlineMcpServerTargets(ids, args).pipe(Effect.result))._tag).toBe(
          "Failure",
        );
        expect(
          (yield* syncInlineMcpServerToAgents(ids, args).pipe(
            Effect.provide(authority.layer),
            Effect.result,
          ))._tag,
        ).toBe("Failure");
        expect(yield* fs.readFileString(file)).toBe(raw);
      }
      expect((yield* authority.observed).records).toHaveLength(0);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect.each(["json", "jsonc", "toml", "yaml", "starlark", "vscode-settings"] as const)(
    "reprojects a previously marked entry completely in %s and repeats without writes",
    (format) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const file = path.join(root, `native.${format}`);
        const raw =
          format === "toml"
            ? '# keep comment\n[mcpServers.context]\ncommand = "old"\nargs = ["stale"]\n[mcpServers.context.x-axm]\ninvalid = true\n[mcpServers.foreign]\ncommand = "keep"\n'
            : format === "yaml"
              ? "# keep comment\nmcpServers:\n  context:\n    command: old\n    args: [stale]\n    x-axm: { invalid: true }\n  foreign:\n    command: keep\n"
              : '{"mcpServers":{"context":{"command":"old","args":["stale"],"x-axm":{"invalid":true}},"foreign":{"command":"keep"}}}';
        yield* fs.writeFileString(file, raw);
        const authority = yield* makeRecordingNativeWriteAuthority;
        const args = {
          workspaceRoot: root,
          serverName: "context",
          serversPath: ["mcpServers"] as const,
          target: { scope: "project" as const, path: file, format, attribution: "agent" as const },
          entry: { command: "new" },
        };
        yield* writeAgentMcpConfig(args).pipe(Effect.provide(authority.layer));
        const updated = yield* fs.readFileString(file);
        expect(
          yield* readNativeMcpValues({
            configPath: file,
            raw: updated,
            format,
            serversPath: args.serversPath,
          }),
        ).toEqual({
          context: { command: "new" },
          foreign: { command: "keep" },
        });
        expect(updated).not.toContain("x-axm");
        if (format === "toml" || format === "yaml") expect(updated).toContain("# keep comment");
        yield* writeAgentMcpConfig(args).pipe(Effect.provide(authority.layer));
        expect(yield* fs.readFileString(file)).toBe(updated);
        expect((yield* authority.observed).records).toHaveLength(1);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect.each([
    'mcpServers = { context = { command = "old", env = { A = "stale" } }, other = { command = "keep" } }\n',
    '[mcpServers]\ncontext = { command = "old", env = { A = "stale" } }\nother = { command = "keep" }\n',
    'mcpServers.context.command = "old"\nmcpServers.context.env.A = "stale"\n[mcpServers.other]\ncommand = "keep"\n',
    '[mcpServers.context]\ncommand = "old"\n[mcpServers.context.env]\nA = "stale"\n[mcpServers.other]\ncommand = "keep"\n',
    'mcpServers = { context.command = "old", context.env.A = "stale", other.command = "keep" }\n',
  ])("replaces complete unfenced TOML values across equivalent layouts: %s", (raw) =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.makeTempDirectoryScoped();
      const file = `${root}/native.toml`;
      yield* fs.writeFileString(file, raw);
      const authority = yield* makeRecordingNativeWriteAuthority;
      const args = {
        workspaceRoot: root,
        serverName: "context",
        serversPath: ["mcpServers"] as const,
        target: {
          scope: "project" as const,
          path: file,
          format: "toml" as const,
          attribution: "agent" as const,
        },
        entry: { command: "new", env: { B: "current" } },
      };
      yield* writeAgentMcpConfig(args).pipe(Effect.provide(authority.layer));
      expect(
        yield* readNativeMcpValues({
          configPath: file,
          raw: yield* fs.readFileString(file),
          format: "toml",
          serversPath: args.serversPath,
        }),
      ).toEqual({ context: args.entry, other: { command: "keep" } });
      const next = yield* fs.readFileString(file);
      yield* writeAgentMcpConfig(args).pipe(Effect.provide(authority.layer));
      expect(yield* fs.readFileString(file)).toBe(next);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "keeps Coder workspace MCP output owned through repeat, update, disable and removal",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const file = path.join(root, ".mcp.json");
        const foreign = { command: "foreign" };
        yield* fs.writeFileString(
          file,
          JSON.stringify({ mcpServers: { foreign }, unrelated: true }),
        );
        const authority = yield* makeRecordingNativeWriteAuthority;
        yield* Effect.gen(function* () {
          const args = {
            workspaceRoot: root,
            nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
            scope: "project",
            serverName: "context",

            entry: {
              kind: "inline",
              connection: { transport: "stdio", command: "node", args: ["context.js"], env: {} },
              enabled: true,
            },
          } as const;
          expect((yield* syncInlineMcpServerToAgents(["coder-agents"], args))[0]?._tag).toBe(
            "success",
          );
          const first = yield* fs.readFileString(file);
          yield* syncInlineMcpServerToAgents(["coder-agents"], args);
          expect(yield* fs.readFileString(file)).toBe(first);
          yield* syncInlineMcpServerToAgents(["coder-agents"], {
            ...args,
            entry: { ...args.entry, connection: { ...args.entry.connection, args: ["next.js"] } },
          });
          const updated = (yield* decodeJsonMcpConfig(
            file,
            yield* fs.readFileString(file),
            ["mcpServers"],
            "json",
          )).root;
          expect(updated).toMatchObject({
            unrelated: true,
            mcpServers: {
              foreign,
              context: { command: "node", args: ["next.js"] },
            },
          });
          const removal = {
            workspaceRoot: root,
            target: { scope: "project", path: ".mcp.json", format: "json", attribution: "shared" },
            serverNames: ["context"],
            serversPath: ["mcpServers"],
            activationField: { required: null, accepted: [null] },
          } as const;
          yield* removeAgentMcpConfigs({ ...removal, disableOnly: true });
          expect(
            (yield* decodeJsonMcpConfig(
              file,
              yield* fs.readFileString(file),
              ["mcpServers"],
              "json",
            )).root,
          ).toEqual({ unrelated: true, mcpServers: { foreign } });
          yield* syncInlineMcpServerToAgents(["coder-agents"], args);
          yield* removeAgentMcpConfigs({ ...removal, disableOnly: false });
          expect(
            (yield* decodeJsonMcpConfig(
              file,
              yield* fs.readFileString(file),
              ["mcpServers"],
              "json",
            )).root,
          ).toEqual({ unrelated: true, mcpServers: { foreign } });
        }).pipe(Effect.provide(authority.layer));
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "projects OpenCode secrets into the exact nested user destination and preserves sibling settings",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const xdg = yield* fs.makeTempDirectoryScoped();
        const file = path.join(xdg, "opencode/opencode.json");
        yield* fs.makeDirectory(path.dirname(file), { recursive: true });
        const foreign = { type: "local", command: ["foreign"], disabled: true };
        yield* fs.writeFileString(
          file,
          JSON.stringify({
            mcp: { timeout: { startup: 45000 }, servers: { foreign } },
            model: "foreign-model",
          }),
        );
        const authority = yield* makeRecordingNativeWriteAuthority;
        yield* Effect.gen(function* () {
          const targets = yield* syncInlineMcpServerToAgents(["opencode"], {
            workspaceRoot: root,
            nativeDirectoryInputs: { skillsDirectoryOverrides: {}, xdgConfigRoot: xdg },
            scope: "user",
            serverName: "context",

            entry: {
              kind: "inline",
              connection: {
                transport: "streamable-http",
                url: "https://example.test/mcp",
                headers: {
                  Authorization: { template: ["Bearer ", { env: "TOKEN" }] },
                  "X-Secondary": { env: "SECOND" },
                },
              },
              enabled: false,
            },
          });
          expect(targets).toHaveLength(1);
          expect(targets[0]).toMatchObject({ _tag: "success" });
          expect(targets[0]?.targets?.[0]?.nativeLocation?.address).toEqual({
            kind: "key-path",
            path: file,
            keys: ["mcp", "servers", "context"],
          });
          const raw = yield* fs.readFileString(file);
          const document = (yield* decodeJsonMcpConfig(file, raw, ["mcp", "servers"], "json")).root;
          expect(document).toMatchObject({
            model: "foreign-model",
            mcp: {
              timeout: { startup: 45000 },
              servers: {
                foreign,
                context: {
                  type: "remote",
                  disabled: true,
                  headers: { Authorization: "Bearer {env:TOKEN}", "X-Secondary": "{env:SECOND}" },
                },
              },
            },
          });
        }).pipe(Effect.provide(authority.layer));
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect.each(['{"mcp":null}', '{"mcp":[]}', '{"mcp":{"servers":42}}'])(
    "refuses occupied nested containers without mutations: %s",
    (raw) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const file = path.join(root, "native.json");
        yield* fs.writeFileString(file, raw);
        const authority = yield* makeRecordingNativeWriteAuthority;
        const result = yield* writeAgentMcpConfig({
          workspaceRoot: root,
          serverName: "context",
          serversPath: ["mcp", "servers"],
          entry: managedEntry,

          target: { scope: "project", path: "native.json", format: "json", attribution: "agent" },
        }).pipe(Effect.result, Effect.provide(authority.layer));
        expect(result._tag).toBe("Failure");
        expect(yield* fs.readFileString(file)).toBe(raw);
        expect((yield* authority.observed).records).toEqual([]);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("refuses a YAML insertion that would also mutate an unrelated alias", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const raw = "mcpServers: &shared {}\nforeign: *shared\n";
      const file = path.join(root, "native.yaml");
      yield* fs.writeFileString(file, raw);
      const authority = yield* makeRecordingNativeWriteAuthority;
      const result = yield* writeAgentMcpConfig({
        workspaceRoot: root,
        serverName: "context",
        serversPath: ["mcpServers"] as const,
        entry: managedEntry,

        target: { scope: "project", path: "native.yaml", format: "yaml", attribution: "agent" },
      }).pipe(Effect.provide(authority.layer), Effect.result);
      expect(result._tag).toBe("Failure");
      if (result._tag === "Failure") expect(result.failure._tag).toBe("McpConfigInvalid");
      expect(yield* fs.readFileString(file)).toBe(raw);
      expect((yield* authority.observed).records).toHaveLength(0);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "reports unchanged owned units and distinguishes a new key from its existing file",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const target = {
          scope: "project",
          path: "native.json",
          format: "json",
          attribution: "agent",
        } as const;
        yield* fs.writeFileString(path.join(root, target.path), "{}");
        const authority = yield* makeRecordingNativeWriteAuthority;
        yield* Effect.gen(function* () {
          const args = {
            workspaceRoot: root,
            target,
            serverName: "context",
            serversPath: ["mcpServers"] as const,
            entry: managedEntry,
          } as const;
          const inserted = yield* writeAgentMcpConfig(args);
          expect(inserted.targets[0]?.change).toBe("updated");
          expect(inserted.targets[0]?.nativeLocation?.state).toBe("created");
          const repeated = yield* writeAgentMcpConfig(args);
          expect(repeated.targets[0]?.change).toBe("unchanged");
          expect(repeated.targets[0]?.nativeLocation?.address).toEqual({
            kind: "key-path",
            path: path.join(root, target.path),
            keys: ["mcpServers", "context"],
          });
          expect(repeated.targets[0]?.nativeLocation?.state).toBe("unchanged");
          expect((yield* authority.observed).records).toHaveLength(1);
        }).pipe(Effect.provide(authority.layer));
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("replaces an occupied jsonc entry", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const file = path.join(root, "native");
      yield* fs.writeFileString(file, '{\n// keep\n"mcpServers":{"context":null}}');
      const authority = yield* makeRecordingNativeWriteAuthority;
      const result = yield* writeAgentMcpConfig({
        workspaceRoot: root,
        serverName: "context",
        serversPath: ["mcpServers"] as const,
        target: { scope: "project", path: "native", format: "jsonc", attribution: "agent" },
        entry: managedEntry,
      }).pipe(Effect.provide(authority.layer), Effect.result);
      expect(result._tag).toBe("Success");
      expect(
        yield* readNativeMcpValues({
          configPath: file,
          raw: yield* fs.readFileString(file),
          format: "jsonc",
          serversPath: ["mcpServers"],
        }),
      ).toEqual({ context: managedEntry });
      expect((yield* authority.observed).records).toHaveLength(1);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("adopts only the exact observed declaration and preserves siblings", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const file = path.join(root, "native.json");
      const authority = yield* makeRecordingNativeWriteAuthority;
      const expectedEntry = { command: "node" };
      const write = writeAgentMcpConfig({
        workspaceRoot: root,
        serverName: "context",
        serversPath: ["mcpServers"] as const,
        target: { scope: "project", path: "native.json", format: "json", attribution: "agent" },
        entry: managedEntry,
        adoption: { filePath: file, expectedEntry },
      });
      const changed = '{"mcpServers":{"context":{"command":"changed"}},"foreign":true}';
      yield* fs.writeFileString(file, changed);
      expect((yield* write.pipe(Effect.provide(authority.layer), Effect.result))._tag).toBe(
        "Failure",
      );
      expect(yield* fs.readFileString(file)).toBe(changed);
      yield* fs.writeFileString(
        file,
        '{"mcpServers":{"context":{"command":"node"}},"foreign":true}',
      );
      yield* write.pipe(Effect.provide(authority.layer));
      expect(yield* fs.readFileString(file)).toContain('"foreign":true');
      expect((yield* authority.observed).records).toHaveLength(0);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect.each(["entry removed", "file removed", "alias retargeted"] as const)(
    "refuses explicit adoption after the observed %s",
    (change) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const original = path.join(root, "original.json");
        const replacement = path.join(root, "replacement.json");
        const alias = path.join(root, "native.json");
        const raw = '{"mcpServers":{"context":{"command":"node"}},"foreign":true}';
        yield* fs.writeFileString(original, raw);
        yield* fs.writeFileString(replacement, raw);
        yield* fs.symlink("original.json", alias);
        const authority = yield* makeRecordingNativeWriteAuthority;
        const adoption = {
          filePath: yield* fs.realPath(alias),
          expectedEntry: { command: "node" },
        };
        if (change === "entry removed")
          yield* fs.writeFileString(original, '{"mcpServers":{},"foreign":true}');
        else if (change === "file removed") yield* fs.remove(original);
        else {
          yield* fs.remove(alias);
          yield* fs.symlink("replacement.json", alias);
        }
        const result = yield* writeAgentMcpConfig({
          workspaceRoot: root,
          serverName: "context",
          serversPath: ["mcpServers"] as const,
          target: { scope: "project", path: "native.json", format: "json", attribution: "agent" },
          entry: managedEntry,
          adoption,
        }).pipe(Effect.provide(authority.layer), Effect.result);
        expect(result._tag).toBe("Failure");
        expect((yield* authority.observed).records).toEqual([]);
        expect(yield* fs.readFileString(replacement)).toBe(raw);
        expect(yield* fs.readLink(alias)).toBe(
          change === "alias retargeted" ? "replacement.json" : "original.json",
        );
        if (change === "file removed") expect(yield* fs.exists(original)).toBe(false);
        else
          expect(yield* fs.readFileString(original)).toBe(
            change === "entry removed" ? '{"mcpServers":{},"foreign":true}' : raw,
          );
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("writes aliased Claude and Cursor configuration once and repeats without changes", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.makeDirectory(path.join(root, ".cursor"));
      yield* fs.writeFileString(
        path.join(root, ".mcp.json"),
        '{"mcpServers":{"foreign":{"command":"foreign"}},"unrelated":true}\n',
      );
      yield* fs.symlink("../.mcp.json", path.join(root, ".cursor/mcp.json"));
      const authority = yield* makeRecordingNativeWriteAuthority;
      const sync = syncInlineMcpServerToAgents(["claude-code", "cursor"], {
        nativeDirectoryInputs: { skillsDirectoryOverrides: {} },

        workspaceRoot: root,
        serverName: "context",
        entry: {
          kind: "inline",
          connection: { transport: "stdio", command: "node", env: {} },
          enabled: true,
        },
      }).pipe(Effect.provide(authority.layer));
      const outcomes = yield* sync;
      expect(outcomes.map((outcome) => outcome._tag)).toEqual(["success", "success"]);
      expect((yield* authority.observed).records).toHaveLength(1);
      const beforeRepeat = yield* fs.readFileString(path.join(root, ".mcp.json"));
      const beforeInfo = yield* fs.stat(path.join(root, ".mcp.json"));
      expect(JSON.parse(beforeRepeat)).toEqual({
        mcpServers: {
          foreign: { command: "foreign" },
          context: { type: "stdio", command: "node" },
        },
        unrelated: true,
      });
      expect((yield* sync).map((outcome) => outcome._tag)).toEqual(["success", "success"]);
      expect((yield* authority.observed).records).toHaveLength(1);
      expect(yield* fs.readFileString(path.join(root, ".mcp.json"))).toBe(beforeRepeat);
      expect((yield* fs.stat(path.join(root, ".mcp.json"))).mtime).toEqual(beforeInfo.mtime);
      expect(yield* fs.readLink(path.join(root, ".cursor/mcp.json"))).toBe("../.mcp.json");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect.each([false, true])(
    "refuses an uncertain additional MCP reader only when configured: %s",
    (configured) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const alias = path.join(root, "opencode.jsonc");
        yield* fs.symlink(".mcp.json", alias);
        const sentinel = path.join(root, "keep.txt");
        yield* fs.writeFileString(sentinel, "Foreign bytes\n");
        const agentIds = configured ? ["claude-code", "opencode"] : ["claude-code"];
        const args = {
          nativeDirectoryInputs: { skillsDirectoryOverrides: {} },

          workspaceRoot: root,
          serverName: "context",
          entry: {
            kind: "inline" as const,
            connection: { transport: "stdio" as const, command: "node", env: {} },
            enabled: true,
          },
        };
        const authority = yield* makeRecordingNativeWriteAuthority;
        const preview = yield* validateInlineMcpServerTargets(agentIds, args).pipe(Effect.result);
        expect(preview._tag).toBe(configured ? "Failure" : "Success");
        expect(yield* fs.exists(path.join(root, ".mcp.json"))).toBe(false);
        expect(yield* fs.exists(path.join(root, "opencode.json"))).toBe(false);
        const applied = yield* syncInlineMcpServerToAgents(agentIds, args).pipe(
          Effect.provide(authority.layer),
          Effect.result,
        );
        expect(applied._tag).toBe(configured ? "Failure" : "Success");
        if (configured) {
          expect(preview).toMatchObject({
            failure: { _tag: "McpConfigInvalid", detail: expect.stringContaining("opencode") },
          });
          expect((yield* authority.observed).records).toHaveLength(0);
          expect(yield* fs.exists(path.join(root, ".mcp.json"))).toBe(false);
          expect(yield* fs.exists(path.join(root, "opencode.json"))).toBe(false);
        } else {
          expect((yield* authority.observed).records).toHaveLength(1);
          expect(yield* fs.readFileString(path.join(root, ".mcp.json"))).toContain("context");
        }
        expect(yield* fs.readLink(alias)).toBe(".mcp.json");
        expect(yield* fs.readFileString(sentinel)).toBe("Foreign bytes\n");
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect.each([
    '{\n// user comment\n"mcpServers":{},"foreign":true\n}',
    '{"mcpServers":{},"foreign":true,}',
  ])("refuses incompatible JSONC syntax when one co-reader requires strict JSON: %s", (raw) =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const capability = configuredMcpCapability("claude-code");
      const config =
        capability === undefined ? undefined : declaredMcpWriterTargets(capability)[0]?.config;
      if (config === undefined) return expect.fail("Expected Claude MCP configuration");
      const resolution = resolveSharedMcpTarget({
        transport: "stdio",
        members: [
          {
            agentId: "first-jsonc",
            locationId: "project",
            configured: true,
            config,
            target: {
              path: "native.json",
              scope: "project",
              format: "jsonc",
              attribution: "agent",
            },
          },
          {
            agentId: "second-json",
            locationId: "project",
            configured: true,
            config,
            target: { path: "native.json", scope: "project", format: "json", attribution: "agent" },
          },
        ],
      });
      if (resolution._tag !== "resolved") return expect.fail("Expected common strict JSON grammar");
      expect(resolution.target.format).toBe("json");
      const file = path.join(root, "native.json");
      yield* fs.writeFileString(file, raw);
      const result = yield* validateAgentMcpConfigWrite({
        workspaceRoot: root,
        serverName: "context",
        serversPath: ["mcpServers"] as const,
        target: resolution.target,
        entry: managedEntry,
      }).pipe(Effect.result);
      expect(result._tag).toBe("Failure");
      expect(yield* fs.readFileString(file)).toBe(raw);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("refuses a leaf alias outside the selected workspace", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const outside = yield* fs.makeTempDirectoryScoped();
      const file = path.join(outside, "native.json");
      yield* fs.writeFileString(file, "{}\n");
      yield* fs.symlink(file, path.join(root, "alias.json"));
      const result = yield* validateAgentMcpConfigWrite({
        workspaceRoot: root,
        serverName: "context",
        serversPath: ["mcpServers"] as const,
        target: { scope: "project", path: "alias.json", format: "json", attribution: "agent" },
        entry: managedEntry,
      }).pipe(Effect.result);
      expect(result._tag).toBe("Failure");
      expect(yield* fs.readFileString(file)).toBe("{}\n");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
  it.effect("shares ordinary references with all native HTTP readers", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const authority = yield* makeRecordingNativeWriteAuthority;
      const outcomes = yield* syncInlineMcpServerToAgents(["claude-code", "github-copilot-cli"], {
        workspaceRoot: root,
        nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
        serverName: "context",

        entry: {
          kind: "inline",
          connection: {
            transport: "streamable-http",
            url: "https://mcp.example.test/mcp",
            headers: { Authorization: { template: ["Bearer ", { env: "TOKEN" }] } },
          },
          enabled: true,
        },
      }).pipe(Effect.provide(authority.layer));
      expect(outcomes.map((outcome) => outcome._tag)).toEqual(["success", "success"]);
      expect((yield* authority.observed).records).toHaveLength(1);
      const native = yield* fs.readFileString(path.join(root, ".mcp.json"));
      expect(native).toContain("${TOKEN}");
      expect(native).not.toContain('"x-axm"');
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("literal defaults are refused without native interpolation", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const authority = yield* makeRecordingNativeWriteAuthority;
      const result = yield* syncInlineMcpServerToAgents(["claude-code", "github-copilot-cli"], {
        workspaceRoot: root,
        nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
        serverName: "context",

        entry: {
          kind: "inline",
          connection: {
            transport: "stdio",
            command: "node",
            env: { REGION: "${REGION:-fallback}" },
          },
          enabled: true,
        },
      }).pipe(Effect.result, Effect.provide(authority.layer));
      expect(result._tag).toBe("Failure");
      if (result._tag === "Failure")
        expect(result.failure).toMatchObject({
          _tag: "McpSharedTargetConflict",
          reason: expect.stringContaining("literal native metasyntax"),
        });
      expect((yield* authority.observed).records).toHaveLength(0);
      expect(yield* fs.exists(path.join(root, ".mcp.json"))).toBe(false);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
