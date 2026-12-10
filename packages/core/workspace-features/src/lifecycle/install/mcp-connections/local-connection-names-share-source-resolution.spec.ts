import { readExtensionManifest } from "@agentxm/extension-content";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as nodePath from "node:path";
import * as Schema from "effect/Schema";
import { LockfileSchema, parseLockfileToml } from "@agentxm/workspace-kernel/workspace-state";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import {
  workspaceQuery,
  SettingsReader,
  DesiredStateReader,
  LockfileReader,
} from "@agentxm/workspace-kernel/workspace-state";
import {
  parseMcpServerInstallRequest,
  resolveMcpServerSourceRequest,
  discoverMcpServerRefs,
  finalizeMcpServerInstallIntent,
  planMcpServerInstall,
} from "@agentxm/extension-kinds/mcp-connections";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach, vi } from "vitest";
import {
  decodeMcpServerManifestAt,
  decodeMcpServerManifestRead,
} from "@agentxm/workspace-kernel/agent-adapters";

import { defineSpecification } from "@agentxm/specification-metadata";

import { readSettings } from "../test-helpers.js";
import { serveBareRepository } from "../../../testing/git-repositories.js";
import { applyUpdate, configuredUpdateRequest, expectResolved } from "../../update/test-helpers.js";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
  makeInstallWorld,
  type InstallWorld,
} from "../../../testing/install-world.js";

export const specification = defineSpecification({
  requirement: "cli/mcps/install/local-connection-names-share-source-resolution",
  title: "One registry MCP source supports multiple independently named local connections",
  statement:
    "Installing a Registry, Git, or local-path MCP server under a local name with --as shall add one connection per name, sharing one accepted resolution per source, and shall use each local name verbatim as the agent-native key; updating or reinstalling any of those connections shall match its own accepted source rather than conflict with it.",
  class: "functional",
  role: "experience",
  goals: ["extension-adoption", "workspace-intent-fidelity", "agent-interoperability"],
  boundaryRationale:
    "Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.",
  boundary: "platform",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Install locally named MCP connections", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  const setup = (): InstallWorld => {
    const world = makeInstallWorld();
    cleanups.push(world.cleanup);
    world.registry.writeMcp("context", [{ version: "1.0.0" }]);
    return world;
  };

  it.effect(
    "MCP source and supplied-manifest consumers parse the same admitted text once and distinguish a replacement",
    () => {
      const world = setup();
      const file = nodePath.join(world.workspace.root, "mcp.json");
      const content = (version: string) =>
        JSON.stringify({
          type: "mcp-server",
          owner: "@acme",
          name: "context",
          version,
          server: {
            name: "io.example/context",
            description: "Parser count fixture",
            version,
            remotes: [{ type: "streamable-http", url: "https://context.example.test/mcp" }],
          },
        });
      const initial = content("1.0.0");
      const changed = content("2.0.0");
      fs.writeFileSync(file, initial);
      return world.workspace
        .provide(
          Effect.gen(function* () {
            const recorder = yield* FileSystemRecorder;
            const parser = vi.spyOn(JSON, "parse");
            const count = (raw: string) =>
              parser.mock.calls.filter(([text]) => text === raw).length;
            try {
              const pair = (raw: string) =>
                workspaceQuery(
                  Effect.all(
                    [
                      decodeMcpServerManifestAt(file),
                      decodeMcpServerManifestAt(file),
                      decodeMcpServerManifestRead(file, Effect.succeed(raw)),
                      readExtensionManifest(nodePath.dirname(file), "mcp-server").pipe(
                        Effect.map(({ manifest }) => manifest),
                      ),
                    ],
                    { concurrency: 4 },
                  ),
                );
              const first = yield* pair(initial);
              expect(first.map((row) => row.version)).toEqual(["1.0.0", "1.0.0", "1.0.0", "1.0.0"]);
              expect(first[0]).not.toBe(first[1]);
              expect(recorder.contentReads(file)).toBe(1);
              expect(count(initial)).toBe(1);
              fs.writeFileSync(file, changed);
              const second = yield* pair(initial);
              expect(second.map((row) => row.version)).toEqual([
                "2.0.0",
                "2.0.0",
                "1.0.0",
                "2.0.0",
              ]);
              expect(recorder.contentReads(file)).toBe(2);
              expect(count(changed)).toBe(1);
              expect(count(initial)).toBe(1);
            } finally {
              parser.mockRestore();
            }
          }),
        )
        .pipe(
          Effect.scoped,
          Effect.provide(
            Layer.merge(NodeServices.layer, layerRecordingFileSystem(NodeFileSystem.layer)),
          ),
        );
    },
  );

  it.effect(
    "inspecting a Registry MCP package preserves the workspace observations used by placement and later consumers",
    () => {
      const world = setup();
      const settingsPath = nodePath.join(world.workspace.root, "axm.json");
      const lockPath = nodePath.join(world.workspace.root, "axm.lock");
      return world.workspace
        .provide(
          Effect.gen(function* () {
            const parsed = yield* parseMcpServerInstallRequest({
              source: "@acme/mcps/context",
              localName: Option.none(),
              bind: [],
              bindEnv: [],
              force: false,
              nonInteractive: true,
            });
            const source = yield* resolveMcpServerSourceRequest(parsed);
            const intent = yield* finalizeMcpServerInstallIntent(
              parsed,
              source,
              yield* discoverMcpServerRefs(source),
            );
            const recorder = yield* FileSystemRecorder;
            const reads = () => [
              recorder.contentReads(settingsPath),
              recorder.contentReads(lockPath),
            ];
            const consumers = Effect.gen(function* () {
              const settings = yield* SettingsReader;
              const desired = yield* DesiredStateReader;
              const lock = yield* LockfileReader;
              return yield* Effect.all(
                [settings.configuredAgents, desired.graph(), lock.lockfile],
                { concurrency: 3 },
              );
            });
            const measure = workspaceQuery(
              Effect.gen(function* () {
                recorder.reset();
                const prior = yield* consumers;
                const before = reads();
                const plan = yield* planMcpServerInstall(intent);
                const afterPlan = reads();
                const [first, second] = yield* Effect.all([consumers, consumers], {
                  concurrency: 2,
                });
                expect(
                  plan.jobs.flatMap((job) => job.steps).some((step) => step.readiness === "ready"),
                ).toBe(true);
                expect(first).toEqual(prior);
                expect(second).toEqual(prior);
                expect(afterPlan).toEqual(before);
                expect(reads()).toEqual(before);
                return { agents: prior[0], counts: before };
              }),
            );
            expect((yield* measure).agents).toEqual(["claude-code"]);
            const settings = readSettings(world.workspace);
            fs.writeFileSync(
              settingsPath,
              JSON.stringify({ ...settings, agents: ["claude-code", "cursor"] }),
            );
            const changed = yield* measure;
            expect(changed.agents).toEqual(["claude-code", "cursor"]);
            expect(changed.counts).toEqual([1, 1]);
          }),
        )
        .pipe(
          Effect.scoped,
          Effect.provide(
            Layer.merge(NodeServices.layer, layerRecordingFileSystem(NodeFileSystem.layer)),
          ),
        );
    },
  );

  /** The request `axm mcps install <source> --as <name>` builds. */
  const install = (source: string, localName: string) =>
    applyInstallAcceptingExecutionChanges(
      installRequest({
        type: "mcp-server",
        subject: { kind: "source", source },
        localName,
      }),
    );

  it.effect("records two local settings entries and one accepted source resolution", () => {
    const { workspace } = setup();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* install("@acme/mcps/context", "work-context");
          yield* install("@acme/mcps/context", "personal-context");

          expect(readSettings(workspace)).toMatchObject({
            mcpServers: {
              "work-context": { source: "test:@acme/mcps/context" },
              "personal-context": { source: "test:@acme/mcps/context" },
            },
          });
          const lockfile = Schema.decodeUnknownSync(LockfileSchema)(
            parseLockfileToml(workspace.readFile("axm.lock")).document,
          );
          expect(lockfile).toMatchObject({ lockfileVersion: 1 });
          if (typeof lockfile !== "object" || lockfile === null || !("mcpServers" in lockfile)) {
            throw new Error("Expected an MCP resolution map");
          }
          expect(Object.keys(lockfile.mcpServers ?? {})).toHaveLength(1);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("resolves a new connection within the range a Pack requires of its source", () => {
    const { workspace, registry } = setup();
    registry.writeMcp("context", [{ version: "1.0.0" }, { version: "2.0.0" }]);
    registry.writePack("toolkit", [
      { version: "1.0.0", dependencies: { "@acme/mcps/context": "^1.0.0" } },
    ]);
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstallAcceptingExecutionChanges(
            installRequest({
              type: "pack",
              subject: { kind: "source", source: "@acme/packs/toolkit" },
            }),
          );

          yield* install("@acme/mcps/context", "personal-context");

          expect(readSettings(workspace)).toMatchObject({
            mcpServers: { "personal-context": { source: "test:@acme/mcps/context" } },
          });
          const lockfile = Schema.decodeUnknownSync(LockfileSchema)(
            parseLockfileToml(workspace.readFile("axm.lock")).document,
          );
          if (typeof lockfile !== "object" || lockfile === null || !("mcpServers" in lockfile)) {
            throw new Error("Expected an MCP resolution map");
          }
          // The Pack's member and the new connection share one resolution the Pack admits.
          expect(Object.values(lockfile.mcpServers ?? {})).toEqual([
            expect.objectContaining({ resolved: expect.objectContaining({ version: "1.0.0" }) }),
          ]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("uses each local name verbatim as the agent-native MCP key", () => {
    const { workspace } = setup();
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* install("@acme/mcps/context", "work-context");
          yield* install("@acme/mcps/context", "personal-context");

          const projection: unknown = JSON.parse(workspace.readFile(".mcp.json"));
          expect(projection).toMatchObject({
            mcpServers: {
              "work-context": expect.anything(),
              "personal-context": expect.anything(),
            },
          });
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  const contextManifest = `${JSON.stringify(
    {
      owner: "@acme",
      type: "mcp-server",
      name: "context",
      version: "1.0.0",
      server: {
        name: "ai.agentxm.spec/context",
        description: "The context MCP server.",
        version: "1.0.0",
        packages: [
          {
            registryType: "npm",
            identifier: "@acme/context",
            version: "1.0.0",
            transport: { type: "stdio" },
          },
        ],
      },
    },
    null,
    2,
  )}\n`;

  it.effect.each(["path", "git"] as const)(
    "shares one %s source between two connections and reinstalls one against its own accepted source",
    (transport) =>
      Effect.gen(function* () {
        const { workspace } = setup();
        const sourceRoot = nodePath.join(workspace.root, "vendor", "context");
        fs.mkdirSync(sourceRoot, { recursive: true });
        fs.writeFileSync(nodePath.join(sourceRoot, "mcp.json"), contextManifest);
        const source =
          transport === "path"
            ? "./vendor/context"
            : yield* Effect.acquireRelease(
                Effect.promise(() => {
                  const git = (args: ReadonlyArray<string>) =>
                    execFileSync("git", args, { cwd: sourceRoot, stdio: "ignore" });
                  git(["init", "--quiet", "--initial-branch=main"]);
                  git(["config", "user.email", "test@example.com"]);
                  git(["config", "user.name", "Test"]);
                  git(["add", "."]);
                  git(["commit", "--quiet", "-m", "accepted context"]);
                  return serveBareRepository({
                    root: workspace.root,
                    source: sourceRoot,
                    name: "context",
                  });
                }),
                (served) => Effect.sync(() => served.stop()),
              ).pipe(Effect.map((served) => served.url));

        yield* workspace.provide(
          Effect.gen(function* () {
            yield* install(source, "work-context");
            yield* install(source, "personal-context");
            const resolutions = (): ReadonlyArray<string> =>
              Object.keys(
                Schema.decodeUnknownSync(LockfileSchema)(
                  parseLockfileToml(workspace.readFile("axm.lock")).document,
                ).mcpServers ?? {},
              );
            expect(resolutions()).toEqual([
              expect.stringMatching(new RegExp(`^${transport}:.*:@acme/mcps/context$`, "u")),
            ]);
            const lockBefore = workspace.readFile("axm.lock");

            // The reinstall matches the connection's own accepted source.
            const reinstalled = expectResolved(
              yield* applyUpdate(
                configuredUpdateRequest({
                  type: "mcp-server",
                  nameFilters: ["work-context"],
                  reinstall: true,
                }),
              ),
            );
            expect(
              reinstalled.units.filter((unit) => unit.state === "failed"),
              JSON.stringify(reinstalled),
            ).toEqual([]);
            expect(deriveOperationOutcome(reinstalled), JSON.stringify(reinstalled)).not.toBe(
              "blocked",
            );
            expect(workspace.readFile("axm.lock")).toBe(lockBefore);
          }),
        );
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
    { timeout: 30_000 },
  );
});
