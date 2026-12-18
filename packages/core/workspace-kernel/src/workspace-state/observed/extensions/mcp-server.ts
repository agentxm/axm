/**
 * MCP server subject module: declared/locked/observed payloads, scanner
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
  WorkspaceExtensionKey,
  MembershipOrigin,
  PackMembershipRef,
  Scope,
} from "../types.js";
import { filterMapOccurrences } from "./observed-helpers.js";
import { canonicalAxmPackageRoot } from "./package-root.js";
import { buildWorkspaceRecords, projectPackMemberRows, type SubjectPolicy } from "./projection.js";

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

interface LockedMcpServer {
  readonly name: ExtensionName;
  readonly lockEntry: McpServerLockEntry;
}
type LockedMcpServers = ReadonlyArray<LockedMcpServer>;

/**
 * One observable MCP server materialization. `configFile` is the absolute
 * path to the config file containing the server entry (workspace `.mcp.json`
 * or an agent-native MCP config). For canonical/external AXM occurrences,
 * `configFile` is null and `contentRoot` carries the package directory.
 */
export interface ObservedMcpServer {
  readonly key: WorkspaceExtensionKey<"mcp-server">;
  readonly origin: McpServerDetectionOrigin;
  readonly contentRoot: string | null;
  readonly packageRoot: string | null;
  readonly configFile: string | null;
  readonly sharedLocation?: McpConfigOccurrence["sharedLocation"];
  readonly config: Readonly<Record<string, unknown>> | null;
}
type ObservedMcpServers = ReadonlyArray<ObservedMcpServer>;

interface McpServerPackMember {
  readonly name: ExtensionName;
  readonly providingPack: PackMembershipRef;
}

export interface WorkspaceMcpServerRecord {
  readonly key: WorkspaceExtensionKey<"mcp-server">;
  readonly membershipOrigin: MembershipOrigin<DeclaredMcpServer, McpServerPackMember>;
  readonly activation: ActivationState;
  readonly locked: Option.Option<LockedMcpServer>;
  readonly observed: ReadonlyArray<ObservedMcpServer>;
}

interface UnmanagedMcpServer {
  readonly key: WorkspaceExtensionKey<"mcp-server">;
  readonly observed: ObservedMcpServer;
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

const canonicalToObserved = (
  occ: CanonicalExtensionOccurrence,
  scope: Scope,
): ObservedMcpServer => {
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

const mcpConfigToObserved = (occ: McpConfigOccurrence, scope: Scope): ObservedMcpServer => ({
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
  readonly observed: Effect.Effect<ObservedMcpServers>;
  readonly connections: (graph: DesiredStateGraph | undefined) => Effect.Effect<
    {
      readonly records: ReadonlyArray<WorkspaceMcpServerRecord>;
      readonly unmanaged: ReadonlyArray<UnmanagedMcpServer>;
    },
    SettingsReadError | LockfileReadError
  >;
}

const mcpServerPolicy = (
  scope: Scope,
): SubjectPolicy<
  DeclaredMcpServers,
  LockedMcpServers,
  ObservedMcpServers,
  McpServerPackMember,
  WorkspaceMcpServerRecord,
  UnmanagedMcpServer
> => ({
  declaredEntries: (d) => d,
  declaredName: (e) => e.name,
  declaredActivation: (entry) => (entry.entry.enabled === false ? "disabled" : "enabled"),
  // An inline connection defines itself; only a source-less, non-inline entry
  // configures a member another Pack supplies.
  declaresAcquisition: (entry) => entry.entry.kind !== "configuration",
  lockedEntries: (r) => r,
  lockedName: (e) => e.name,
  observedEntries: (a) => a,
  observedName: (e) => e.key.name,
  packMember: ({ name, pack }) => ({ name, providingPack: pack }),
  observationsForRecord: (name, observed) => observed.filter((a) => a.key.name === name),
  notClaimedBySubjectPolicy: () => true,
  buildWorkspaceRecord: (input) => ({
    key: { scope, type: "mcp-server", name: input.name },
    membershipOrigin: input.membershipOrigin,
    activation: input.activation,
    locked: input.locked,
    observed: input.observed,
  }),
  buildUnmanagedRow: (entry) => ({
    key: { scope, type: "mcp-server", name: entry.key.name },
    observed: entry,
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
    const observed = yield* Effect.cached(
      Effect.gen(function* () {
        const canonical = yield* scanners.canonical;
        const mcpConfig = yield* scanners.mcpConfig;
        return [
          ...filterMapOccurrences(canonical, "mcp-server", (occ) =>
            canonicalToObserved(occ, scope),
          ),
          ...mcpConfig.map((occ) => mcpConfigToObserved(occ, scope)),
        ];
      }),
    );
    const policy = mcpServerPolicy(scope);
    const connections: McpServerExtensionsApi["connections"] = (graph) =>
      Effect.gen(function* () {
        const settings = yield* declared;
        const lock = yield* loaders.lockfile;
        const locked: LockedMcpServer[] = [];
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
          if (entry !== undefined) locked.push({ name, lockEntry: entry });
          const root = deps.canonicalPath(node, entry);
          if (root !== undefined) namesByRoot.set(root, [...(namesByRoot.get(root) ?? []), name]);
        }
        const bound = (yield* observed).flatMap((row) => {
          if (row.packageRoot === null) return [row];
          const aliases = namesByRoot.get(row.packageRoot);
          if (aliases === undefined) return localNames.has(row.key.name) ? [] : [row];
          return aliases.map((name) => ({ ...row, key: { ...row.key, name } }));
        });
        const layers = {
          declared: Effect.succeed(settings),
          locked: Effect.succeed(Option.some(locked)),
          observed: Effect.succeed(bound),
          policy,
        };
        const direct = yield* buildWorkspaceRecords(layers);
        const members = yield* projectPackMemberRows({
          ...layers,
          bindings: graph === undefined ? [] : packMemberBindings(graph, scope, "mcp-server"),
        });
        const memberNames = new Set(members.map((row) => row.key.name));
        return {
          records: [...direct.records, ...members],
          unmanaged: direct.unmanaged.filter((row) => !memberNames.has(row.key.name)),
        };
      });
    return { declared, observed, connections };
  });
