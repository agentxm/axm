import * as Result from "effect/Result";
import type { McpBinding } from "@agentxm/workspace-kernel/agent-adapters";
import { McpServerLockEntrySchema } from "@agentxm/workspace-kernel/workspace-state";
import * as Schema from "effect/Schema";
import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { NativeWriteAuthorityPermissive } from "@agentxm/workspace-kernel/agent-adapters/testing";
import { FootprintRecorderTest } from "@agentxm/workspace-kernel/planning/testing";
import { recordFootprint } from "@agentxm/workspace-kernel/settlement";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";
import { afterEach, beforeEach, vi } from "vitest";
import {
  CodingAgentRepository,
  type CodingAgentRepositoryService,
} from "@agentxm/workspace-kernel/projection";
import {
  type WorkspaceStateMutationFailure,
  AcceptedResolutionWriter,
  DesiredStateWriter,
  SettingsWriter,
  type SetMcpServerArgs,
  computeMaterializedTreeIntegrity,
  McpSourceKey,
  acquiredPackageRelativePath,
  registrySourceLockFields,
  type McpServerLockEntry,
} from "@agentxm/workspace-kernel/workspace-state";
import { type ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import type {
  McpServerExtensionRef,
  RegistryMcpServerRef,
} from "@agentxm/extension-model/unstable/extensions/refs/mcp-server";
import {
  SourceHostProviders,
  type SourceHostProvidersService,
} from "@agentxm/workspace-kernel/sources";
import { WorkspaceReadTest } from "@agentxm/workspace-kernel/workspace-state/testing";
import { type InstallMcpServerOperation } from "@agentxm/workspace-kernel/materialization";
import { installMcpServer } from "./install-operation.js";
import { McpServerManagerLive } from "../manager.js";

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

const defaultAgentRepo: CodingAgentRepositoryService = {
  get: () => Effect.die(new Error("not implemented in test")),
  all: Effect.succeed([]),
  getConfiguredAgents: () => Effect.succeed([]),
  getMaterializationAgents: () => Effect.succeed([]),
  getUnknownConfiguredAgentIds: () => Effect.succeed([]),
};

const DEFAULT_REGISTRY_LOCATION = "file:///tmp/reg";

type AcceptedResolutions = NonNullable<Parameters<typeof WorkspaceReadTest>[0]["lockfile"]>;

/**
 * The accepted resolutions a test workspace holds: one Registry row per
 * canonical MCP tree present under the install root, at the tree's current
 * integrity, so a test that lays a canonical tree down starts from accepted
 * state rather than from drift.
 */
const acceptedCanonicalTrees = (base: string): Effect.Effect<AcceptedResolutions> =>
  Effect.gen(function* () {
    const root = path.dirname(
      path.dirname(path.dirname(registryCanonicalPath(base, "@community", "my-server"))),
    );
    const mcpServers: Record<string, McpServerLockEntry> = {};
    const owners = fs.existsSync(root) ? fs.readdirSync(root) : [];
    for (const owner of owners) {
      const mcpsRoot = path.join(root, owner, "mcps");
      const names = fs.existsSync(mcpsRoot) ? fs.readdirSync(mcpsRoot) : [];
      for (const name of names) {
        const treeIntegrity = yield* computeMaterializedTreeIntegrity(
          path.join(mcpsRoot, name),
        ).pipe(Effect.orDie);
        mcpServers[
          McpSourceKey.encode({
            kind: "registry",
            endpoint: decodeRegistryEndpointSync(DEFAULT_REGISTRY_LOCATION),
            owner,
            name,
          })
        ] = {
          ...registrySourceLockFields({
            source: makeRegistryRef().source,
            owner: decodeHandleSync(owner),
            name: decodeExtensionNameSync(name),
            version: decodeVersionSync("1.0.0"),
            integrity: `sha512-${"A".repeat(86)}==`,
            publisherBindingId: "hbnd_test",
            treeIntegrity,
          }),
        };
      }
    }
    return { lockfileVersion: 1, skills: {}, mcpServers } as const satisfies AcceptedResolutions;
  }).pipe(Effect.provide(NativePlatformTest));

const withServices = (
  axmDir: string,
  setMcpServer?: (args: SetMcpServerArgs) => Effect.Effect<void, WorkspaceStateMutationFailure>,
  agentRepo?: CodingAgentRepositoryService,
) => {
  const sourceProviders: SourceHostProvidersService = {
    resolveNamedRegistry: () => Effect.die("not used"),
    find: () => Effect.succeed<ReadonlyArray<ExtensionRef>>([]),
    fetch: (ref) =>
      Effect.succeed(
        ref.refType !== "registry"
          ? { directory: new URL(ref.location).pathname }
          : { directory: new URL(ref.source.location.href).pathname },
      ),
    acquireForTransition: (ref) =>
      Effect.succeed(
        ref.refType !== "registry"
          ? { directory: new URL(ref.location).pathname }
          : { directory: new URL(ref.source.location.href).pathname },
      ),
    cloneUrl: () => Option.none(),
    origin: (source) =>
      source.type === "registry"
        ? source.location.href
        : source.type === "local"
          ? source.path
          : source.type,
  };

  return Layer.provideMerge(
    McpServerManagerLive,
    Layer.mergeAll(
      Layer.mergeAll(
        Layer.provideMerge(RegistryTransportTest(FetchHttpClient.layer), NativePlatformTest),
        NativeWriteAuthorityPermissive,
        FootprintRecorderTest,
      ),
      WorkspaceReadTest({
        baseDir: path.dirname(axmDir),
        runtimeDir: axmDir,
        settings: { agents: [] },
        acceptedResolutions: acceptedCanonicalTrees(path.dirname(axmDir)),
      }),
      Layer.mock(SettingsWriter, { setEntry: () => Effect.void }),
      // The mocked state writers stand in for durable writes, so they record
      // the footprint a real write would; the install classifies from it.
      Layer.mock(DesiredStateWriter, {
        declare: (type, args) =>
          recordFootprint({ path: path.join(axmDir, "axm.json"), change: "modified" }).pipe(
            Effect.andThen(
              type === "mcp-server" && "resolutionKey" in args
                ? (setMcpServer?.(args) ?? Effect.void)
                : Effect.void,
            ),
          ),
      }),
      Layer.mock(AcceptedResolutionWriter, {
        setAccepted: (type, _key, entry) =>
          recordFootprint({ path: path.join(axmDir, "axm.lock"), change: "modified" }).pipe(
            Effect.andThen(
              Effect.suspend(() =>
                type !== "mcp-server" || Schema.is(McpServerLockEntrySchema)(entry)
                  ? Effect.void
                  : Effect.die(new Error("Expected an accepted MCP lock entry")),
              ),
            ),
          ),
      }),
      Layer.succeed(SourceHostProviders, sourceProviders),
      Layer.succeed(CodingAgentRepository, agentRepo ?? defaultAgentRepo),
    ),
  );
};

const makeRegistryRef = (
  overrides: {
    name?: string;
    owner?: string;
    version?: string;
    integrity?: string;
    location?: string;
  } = {},
): RegistryMcpServerRef => {
  const name = overrides.name ?? "my-server";

  return {
    type: "mcp-server",
    refType: "registry",

    publisherBindingId: "hbnd_test",
    source: {
      type: "registry",
      name: "agentxm",
      location: decodeRegistryEndpointSync(overrides.location ?? DEFAULT_REGISTRY_LOCATION),
      owner: Option.none(),
    },
    server: { name: decodeExtensionNameSync(name) },
    owner: decodeHandleSync(overrides.owner ?? "@community"),
    name: decodeExtensionNameSync(name),
    version: decodeVersionSync(overrides.version ?? "1.0.0"),
    integrity: Option.fromUndefinedOr(overrides.integrity || undefined),
    packages: [],
  };
};

const registryCanonicalPath = (base: string, owner: string, name: string) =>
  path.join(
    base,
    "agent_extensions",
    Result.getOrThrow(acquiredPackageRelativePath(makeRegistryRef({ owner, name }), "mcps", name)),
  );

const makeUnsafeRegistryRef = (overrides: { owner: string }): RegistryMcpServerRef => ({
  ...makeRegistryRef(),
  // Assertion needed: this test intentionally constructs an invalid ref to hit runtime guards.
  owner: overrides.owner as unknown as RegistryMcpServerRef["owner"],
});

const makeOp = (
  overrides: {
    ref?: McpServerExtensionRef;
    strictAgentSync?: boolean;
    bindings?: ReadonlyArray<McpBinding>;
  } = {},
): InstallMcpServerOperation => {
  const ref = overrides.ref ?? makeRegistryRef();
  return {
    name: "install-mcp-server",
    args: {
      nonInteractive: true,
      ref,
      force: false,
      declaration: { name: ref.server.name, versionRange: Option.none() },
      strictAgentSync: Option.fromUndefinedOr(overrides.strictAgentSync),
      ...(overrides.bindings === undefined ? {} : { bindings: overrides.bindings }),
    },
  };
};

// -----------------------------------------------------------------------------
// Tests
// -----------------------------------------------------------------------------

describe("installMcpServer", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "install-mcp-server-")));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  const setupBase = () => {
    const base = path.join(tmpDir, "project");
    const axmDir = path.join(base, ".axm");
    fs.mkdirSync(axmDir, { recursive: true });
    return { base, axmDir };
  };

  /** Lays down an accepted canonical tree holding `manifest` as its `mcp.json`. */
  const setupRegistryCanonical = (base: string, server: Record<string, unknown>) => {
    const canonicalPath = registryCanonicalPath(base, "@community", "my-server");
    fs.mkdirSync(canonicalPath, { recursive: true });
    fs.writeFileSync(
      path.join(canonicalPath, "mcp.json"),
      JSON.stringify({
        owner: "@community",
        type: "mcp-server",
        name: "my-server",
        version: "1.0.0",
        server: {
          name: "io.github.community/my-server",
          description: "MCP server my-server",
          version: "1.0.0",
          ...server,
        },
      }),
    );
    return canonicalPath;
  };

  const runnableServer = {
    packages: [
      {
        registryType: "npm",
        identifier: "@community/my-server",
        version: "1.0.0",
        transport: { type: "stdio" },
      },
    ],
  };

  /** Creates a local registry with index.json and a zip archive for an MCP server. */
  const setupLocalRegistry = (opts: { version?: string } = {}) => {
    const owner = "@community";
    const name = "my-server";
    const version = opts.version ?? "1.0.0";
    const registryRoot = path.join(tmpDir, "local-registry");
    const extDir = path.join(registryRoot, "extensions", owner, "mcps", name);
    fs.mkdirSync(extDir, { recursive: true });

    const archiveSourceDir = path.join(tmpDir, "archive-source");
    fs.mkdirSync(archiveSourceDir, { recursive: true });
    fs.writeFileSync(path.join(archiveSourceDir, "server.js"), "module.exports = {}");
    fs.writeFileSync(
      path.join(archiveSourceDir, "mcp.json"),
      JSON.stringify({
        owner,
        name,
        type: "mcp-server",
        version,
        server: {
          name: "ai.example/server",
          description: "Fixture",
          version,
          packages: [
            {
              registryType: "npm",
              identifier: "example-server",
              version,
              transport: { type: "stdio" },
            },
          ],
        },
      }),
    );
    const archivePath = path.join(extDir, `${version}.zip`);
    execSync(`cd "${archiveSourceDir}" && zip -r "${archivePath}" .`);
    const integrity = `sha512-${createHash("sha512").update(fs.readFileSync(archivePath)).digest("base64")}`;
    fs.writeFileSync(
      path.join(extDir, "index.json"),
      JSON.stringify({
        owner,
        name,
        type: "mcp-server",
        publisherBindingId: "hbnd_test",
        archival: null,
        deprecation: null,
        versions: [{ version, published: "2026-11-13T12:00:00Z", integrity }],
      }),
    );

    return { registryRoot };
  };

  it.effect("blocks secret literals before declaration without echoing them", () =>
    Effect.gen(function* () {
      const { axmDir, base } = setupBase();
      setupRegistryCanonical(base, {
        packages: [
          {
            registryType: "npm",
            identifier: "@community/my-server",
            transport: { type: "stdio" },
            environmentVariables: [{ name: "API_TOKEN", isRequired: true, isSecret: true }],
          },
        ],
      });
      let declared = false;
      const result = yield* Effect.result(
        installMcpServer(
          makeOp({
            bindings: [
              { target: { kind: "environment", name: "API_TOKEN" }, value: "private-sentinel" },
            ],
          }),
        ).pipe(
          Effect.provide(
            withServices(axmDir, () =>
              Effect.sync(() => {
                declared = true;
              }),
            ),
          ),
        ),
      );
      expect(result._tag).toBe("Failure");
      expect(declared).toBe(false);
      expect(JSON.stringify(result)).not.toContain("private-sentinel");
    }),
  );

  it.effect("persists a native environment reference without a credential store", () =>
    Effect.gen(function* () {
      const { axmDir, base } = setupBase();
      setupRegistryCanonical(base, {
        packages: [
          {
            registryType: "npm",
            identifier: "@community/my-server",
            version: "1.0.0",
            transport: { type: "stdio" },
            environmentVariables: [{ name: "API_TOKEN", isRequired: true, isSecret: true }],
          },
        ],
      });
      const bindings: ReadonlyArray<McpBinding> = [
        { target: { kind: "environment", name: "API_TOKEN" }, value: { env: "HOST_API_TOKEN" } },
      ];
      let persisted: ReadonlyArray<McpBinding> | undefined;
      const result = yield* installMcpServer(makeOp({ bindings })).pipe(
        Effect.provide(
          withServices(axmDir, (args) =>
            Effect.sync(() => {
              persisted = args.bindings;
            }),
          ),
        ),
      );
      expect(result.result).toBe("success");
      expect(persisted).toEqual(bindings);
    }),
  );

  it.effect("accepts exact registry resolvedVersion for lockfile persistence", () =>
    Effect.gen(function* () {
      const { axmDir } = setupBase();
      const { registryRoot } = setupLocalRegistry({ version: "1.2.3" });
      const setMcpServerFn = vi.fn((_args: SetMcpServerArgs) => Effect.void);

      const result = yield* installMcpServer(
        makeOp({
          ref: makeRegistryRef({
            integrity: "",
            version: "1.2.3",
            location: `file://${registryRoot}`,
          }),
        }),
      ).pipe(Effect.provide(withServices(axmDir, setMcpServerFn)));

      expect(result.result).toBe("success");
      expect(setMcpServerFn).toHaveBeenCalledOnce();
      expect(setMcpServerFn).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "my-server",
          lockEntry: expect.objectContaining({
            resolved: expect.objectContaining({ version: "1.2.3" }),
          }),
        }),
      );
    }),
  );

  it.effect("refuses materialization when accepted integrity disagrees with the registry", () =>
    Effect.gen(function* () {
      const { axmDir } = setupBase();
      const { registryRoot } = setupLocalRegistry();

      const ref = makeRegistryRef({
        integrity: "sha512-WRONG==",
        location: `file://${registryRoot}`,
      });

      const error = yield* Effect.flip(
        installMcpServer(makeOp({ ref })).pipe(Effect.provide(withServices(axmDir))),
      );

      expect(error).toMatchObject({ _tag: "RegistryOperationFailed", category: "conflict" });
    }),
  );

  it.effect("fails when owner contains path traversal", () =>
    Effect.gen(function* () {
      const { axmDir } = setupBase();

      const error = yield* Effect.flip(
        installMcpServer(makeOp({ ref: makeUnsafeRegistryRef({ owner: "../../../etc" }) })).pipe(
          Effect.provide(withServices(axmDir)),
        ),
      );

      expect(error).toMatchObject({ _tag: "McpCanonicalPathUnsafe" });
    }),
  );

  it.effect("fails in strict mode when unknown configured agents exist", () =>
    Effect.gen(function* () {
      const { axmDir, base } = setupBase();
      setupRegistryCanonical(base, runnableServer);

      const error = yield* Effect.flip(
        installMcpServer(makeOp({ strictAgentSync: true })).pipe(
          Effect.provide(
            withServices(axmDir, undefined, {
              ...defaultAgentRepo,
              getUnknownConfiguredAgentIds: () => Effect.succeed(["unknown-agent"]),
            }),
          ),
        ),
      );

      expect(error).toMatchObject({
        _tag: "McpAgentSyncRefused",
        fault: "unknown-agents",
        agentIds: ["unknown-agent"],
      });
    }),
  );
});
