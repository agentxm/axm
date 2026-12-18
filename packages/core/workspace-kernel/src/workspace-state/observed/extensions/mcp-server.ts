/**
 * MCP server subject module: declared/resolved/actual payloads, scanner
 * composition (canonical-extensions + mcp-config(workspace) + mcp-config(agent)),
 * and projections via the shared helper.
 *
 * MCP servers carry a declared `enabled` flag in settings. Disabled servers
 * remain installed on disk and in the lockfile but are removed from agent
 * configs unless the target agent has a native enabled toggle.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { ConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import {
  decodeExtensionNameSync,
  type ExtensionName,
} from "@agentxm/extension-model/unstable/extensions/common";
import type { Lockfile, McpServerLockEntry } from "../../desired/lockfile/schema.js";
import type {
  DesiredExtensionNode,
  DesiredStateGraph,
} from "../../workspace/desired-state-graph.js";
import { acceptedRowKey } from "../../workspace/accepted-reachability.js";
import { packMemberBindings } from "../../workspace/desired-pack-members.js";
import { lockEntries } from "../../workspace/entry-accessors.js";
import type { McpServerEntry, Settings } from "../../desired/settings/schema.js";
import type { LockfileReadError } from "../../desired/lockfile/errors.js";
import type { SettingsReadError } from "../../desired/settings/errors.js";
import type { CanonicalExtensionOccurrence, McpConfigOccurrence } from "../scanners/types.js";
import type {
  ActivationState,
  ExtensionKey,
  InstallationOrigin,
  InstalledPackRef,
  Scope,
} from "../types.js";
import { filterMapOccurrences } from "./actual-helpers.js";
import { canonicalAxmPackageRoot } from "./package-root.js";
import {
  projectInstalledExtensions,
  projectPackMemberRows,
  type SubjectPolicy,
} from "./projection.js";

// ---------------------------------------------------------------------------
// Detection origin
// ---------------------------------------------------------------------------

type McpServerDetectionOrigin =
  | { readonly _tag: "canonical-axm-mcp-server" }
  | { readonly _tag: "workspace-mcp-config" }
  | { readonly _tag: "agent-mcp-config"; readonly agentId: ConfigurableAgentId };

// ---------------------------------------------------------------------------
// Payloads
// ---------------------------------------------------------------------------

interface DeclaredMcpServer {
  readonly name: ExtensionName;
  readonly entry: McpServerEntry;
}
type DeclaredMcpServers = ReadonlyArray<DeclaredMcpServer>;

interface ResolvedMcpServer {
  readonly name: ExtensionName;
  readonly lockEntry: McpServerLockEntry;
}
type ResolvedMcpServers = ReadonlyArray<ResolvedMcpServer>;

/**
 * One observable MCP server materialization. `configFile` is the absolute
 * path to the config file containing the server entry (workspace `.mcp.json`
 * or an agent-native MCP config). For canonical/external AXM occurrences,
 * `configFile` is null and `contentRoot` carries the package directory.
 */
export interface ActualMcpServer {
  readonly key: ExtensionKey<"mcp-server">;
  readonly origin: McpServerDetectionOrigin;
  readonly contentRoot: string | null;
  readonly packageRoot: string | null;
  readonly configFile: string | null;
  readonly sharedLocation?: McpConfigOccurrence["sharedLocation"];
  readonly config: Readonly<Record<string, unknown>> | null;
}
type ActualMcpServers = ReadonlyArray<ActualMcpServer>;

interface McpServerPackMember {
  readonly name: ExtensionName;
  readonly providingPack: InstalledPackRef;
}

export interface InstalledMcpServer {
  readonly key: ExtensionKey<"mcp-server">;
  readonly installationOrigin: InstallationOrigin<DeclaredMcpServer, McpServerPackMember>;
  readonly activation: ActivationState;
  readonly resolved: Option.Option<ResolvedMcpServer>;
  readonly actual: ReadonlyArray<ActualMcpServer>;
}

interface UnmanagedMcpServer {
  readonly key: ExtensionKey<"mcp-server">;
  readonly actual: ActualMcpServer;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const declaredFromSettings = (settings: Settings): DeclaredMcpServers => {
  if (settings.mcpServers === undefined) return [];
  return Object.entries(settings.mcpServers).map(([name, entry]) => ({
    name: decodeExtensionNameSync(name),
    entry,
  }));
};

const canonicalToActual = (occ: CanonicalExtensionOccurrence, scope: Scope): ActualMcpServer => {
  const packageRoot = canonicalAxmPackageRoot(occ);
  return {
    key: { scope, type: "mcp-server", name: occ.name },
    origin: { _tag: "canonical-axm-mcp-server" },
    contentRoot: occ.contentLocation,
    packageRoot,
    configFile: null,
    config: null,
  };
};

const mcpConfigToActual = (occ: McpConfigOccurrence, scope: Scope): ActualMcpServer => ({
  key: { scope, type: "mcp-server", name: occ.name },
  origin:
    occ.surface._tag === "shared"
      ? { _tag: "workspace-mcp-config" }
      : { _tag: "agent-mcp-config", agentId: occ.surface.agentId },
  contentRoot: null,
  packageRoot: null,
  configFile: occ.contentLocation,
  ...(occ.sharedLocation === undefined ? {} : { sharedLocation: occ.sharedLocation }),
  config: occ.config,
});

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

interface McpServerScopedLoaders {
  readonly settings: Effect.Effect<Option.Option<Settings>, SettingsReadError>;
  readonly lockfile: Effect.Effect<Option.Option<Lockfile>, LockfileReadError>;
}

interface McpServerScanners {
  readonly canonical: Effect.Effect<ReadonlyArray<CanonicalExtensionOccurrence>>;
  readonly mcpConfig: Effect.Effect<ReadonlyArray<McpConfigOccurrence>>;
}

export interface McpServerExtensionsApiDeps {
  readonly scope: Scope;
  readonly loaders: McpServerScopedLoaders;
  readonly scanners: McpServerScanners;
  readonly canonicalPath: (
    node: DesiredExtensionNode,
    entry: McpServerLockEntry | undefined,
  ) => string | undefined;
}

export interface McpServerExtensionsApi {
  readonly declared: Effect.Effect<Option.Option<DeclaredMcpServers>, SettingsReadError>;
  readonly actual: Effect.Effect<ActualMcpServers>;
  readonly connections: (graph: DesiredStateGraph | undefined) => Effect.Effect<
    {
      readonly installed: ReadonlyArray<InstalledMcpServer>;
      readonly unmanaged: ReadonlyArray<UnmanagedMcpServer>;
    },
    SettingsReadError | LockfileReadError
  >;
}

const mcpServerPolicy = (
  scope: Scope,
): SubjectPolicy<
  DeclaredMcpServers,
  ResolvedMcpServers,
  ActualMcpServers,
  McpServerPackMember,
  InstalledMcpServer,
  UnmanagedMcpServer
> => ({
  declaredEntries: (d) => d,
  declaredName: (e) => e.name,
  declaredActivation: (entry) => (entry.entry.enabled === false ? "disabled" : "enabled"),
  // An inline connection defines itself; only a source-less, non-inline entry
  // configures a member another Pack supplies.
  declaresAcquisition: (entry) => entry.entry.kind !== "configuration",
  resolvedEntries: (r) => r,
  resolvedName: (e) => e.name,
  actualEntries: (a) => a,
  actualName: (e) => e.key.name,
  packMember: ({ name, pack }) => ({ name, providingPack: pack }),
  attachActualToInstalled: (name, actual) => actual.filter((a) => a.key.name === name),
  notClaimedBySubjectPolicy: () => true,
  buildInstalledRow: (input) => ({
    key: { scope, type: "mcp-server", name: input.name },
    installationOrigin: input.installationOrigin,
    activation: input.activation,
    resolved: input.resolved,
    actual: input.actual,
  }),
  buildUnmanagedRow: (entry) => ({
    key: { scope, type: "mcp-server", name: entry.key.name },
    actual: entry,
  }),
});

/** Native config names are local. A canonical package can supply several
 * local names, but only through the graph's accepted source and package root.
 * Without a readable graph lint can still inspect inline configurations. */
export const makeMcpServerExtensionsApi = (
  deps: McpServerExtensionsApiDeps,
): Effect.Effect<McpServerExtensionsApi> =>
  Effect.gen(function* () {
    const { scope, loaders, scanners } = deps;
    const declared = loaders.settings.pipe(
      Effect.map((opt) => Option.map(opt, declaredFromSettings)),
    );
    const actual = yield* Effect.cached(
      Effect.gen(function* () {
        const canonical = yield* scanners.canonical;
        const mcpConfig = yield* scanners.mcpConfig;
        return [
          ...filterMapOccurrences(canonical, "mcp-server", (occ) => canonicalToActual(occ, scope)),
          ...mcpConfig.map((occ) => mcpConfigToActual(occ, scope)),
        ];
      }),
    );
    const policy = mcpServerPolicy(scope);
    const connections: McpServerExtensionsApi["connections"] = (graph) =>
      Effect.gen(function* () {
        const settings = yield* declared;
        const lock = yield* loaders.lockfile;
        const resolved: ResolvedMcpServer[] = [];
        const namesByRoot = new Map<string, ExtensionName[]>();
        const localNames = new Set<string>(
          Option.getOrElse(settings, () => []).map((row) => row.name),
        );
        for (const node of graph?.nodes ?? []) {
          if (node.type !== "mcp-server") continue;
          const name = decodeExtensionNameSync(node.name);
          localNames.add(name);
          const key = acceptedRowKey(node);
          const entry =
            Option.isSome(key) && Option.isSome(lock)
              ? Option.getOrUndefined(lockEntries["mcp-server"].entry(lock.value, key.value))
              : undefined;
          if (entry !== undefined) resolved.push({ name, lockEntry: entry });
          const root = deps.canonicalPath(node, entry);
          if (root !== undefined) namesByRoot.set(root, [...(namesByRoot.get(root) ?? []), name]);
        }
        const bound = (yield* actual).flatMap((row) => {
          if (row.packageRoot === null) return [row];
          const aliases = namesByRoot.get(row.packageRoot);
          if (aliases === undefined) return localNames.has(row.key.name) ? [] : [row];
          return aliases.map((name) => ({ ...row, key: { ...row.key, name } }));
        });
        const layers = {
          declared: Effect.succeed(settings),
          resolved: Effect.succeed(Option.some(resolved)),
          actual: Effect.succeed(bound),
          policy,
        };
        const direct = yield* projectInstalledExtensions(layers);
        const members = yield* projectPackMemberRows({
          ...layers,
          bindings: graph === undefined ? [] : packMemberBindings(graph, scope, "mcp-server"),
        });
        const memberNames = new Set(members.map((row) => row.key.name));
        return {
          installed: [...direct.installed, ...members],
          unmanaged: direct.unmanaged.filter((row) => !memberNames.has(row.key.name)),
        };
      });
    return { declared, actual, connections };
  });
