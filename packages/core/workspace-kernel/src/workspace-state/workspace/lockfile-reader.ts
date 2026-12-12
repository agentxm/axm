import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import type { AcceptedEntryOptions, LockfileReaderService } from "./read-contracts.js";
export type { LockfileReaderService } from "./read-contracts.js";
/**
 * Lockfile reader: the selected scope's accepted resolutions — the lockfile
 * health probe, the per-type entry maps, one entry by lock key, and the
 * accepted resolution a desired extension's type and name resolve to.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as ServiceMap from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import type { DesiredStateGraph } from "./desired-state-graph.js";
import { acceptedRowKey } from "./accepted-reachability.js";
import { DesiredStateReader, type DesiredStateReaderService } from "./desired-state-reader.js";
import { lockEntries } from "./entry-accessors.js";
import { stateLoadersFor } from "./state-cells.js";
import { WorkspaceLocation } from "./location.js";
import { WorkspaceReads } from "./workspace-operations.js";
import { WorkspaceDocuments, type WorkspaceDocumentsService } from "./documents.js";

export class LockfileReader extends ServiceMap.Service<LockfileReader, LockfileReaderService>()(
  "@agentxm/workspace-kernel/workspace-state/workspace/lockfile-reader/LockfileReader",
) {
  /**
   * Read the selected lockfile, defaulting to an empty one only when absent.
   *
   * @example
   * ```ts
   * import { LockfileReader } from "@agentxm/workspace-kernel/workspace-state"
   * const accepted = LockfileReader.lockfile
   * ```
   */
  static readonly lockfile = LockfileReader.use((reader) => reader.lockfile);

  /**
   * Look up the accepted resolution by workspace name. Missing entries are
   * None. Workspace or lockfile read errors remain failures.
   *
   * @example
   * ```ts
   * import { LockfileReader } from "@agentxm/workspace-kernel/workspace-state"
   * const review = LockfileReader.acceptedEntry("skill", "review")
   * ```
   */
  static acceptedEntry<T extends InstallableExtensionType>(
    type: T,
    name: string,
    options?: AcceptedEntryOptions,
  ) {
    return LockfileReader.use((reader) => reader.acceptedEntry(type, name, options));
  }
}

/**
 * `takesCurrentGraph` is set only for the live reader, whose bound desired
 * reader evaluates live on every call; a read phase's reader never takes a
 * caller's graph, since its phase may end between the caller's evaluation and
 * this lookup.
 */
const lockfileReaderOver = (
  documents: WorkspaceDocumentsService,
  desiredState: DesiredStateReaderService,
  acceptedGraph: DesiredStateGraph | undefined,
  takesCurrentGraph: boolean,
): LockfileReaderService => {
  const lockfile = documents.acceptedResolutions;
  const acceptedConnections =
    acceptedGraph === undefined
      ? undefined
      : new Map(
          acceptedGraph.nodes
            .filter((node) => node.type === "mcp-server")
            .map((node) => [node.name, acceptedRowKey(node)] as const),
        );
  const currentGraph = (options: AcceptedEntryOptions | undefined) =>
    takesCurrentGraph && options?.current !== undefined && options.current.reader === desiredState
      ? Effect.succeed(options.current.graph)
      : desiredState.graph();
  const mcpConnectionKey = (localName: string, options: AcceptedEntryOptions | undefined) =>
    acceptedConnections === undefined
      ? Effect.map(currentGraph(options), (graph) => {
          const node = graph.nodes.find(
            (candidate) => candidate.type === "mcp-server" && candidate.name === localName,
          );
          return node === undefined ? Option.none() : acceptedRowKey(node);
        })
      : Effect.succeed(acceptedConnections.get(localName) ?? Option.none());
  return {
    lockfile,
    state: documents.acceptedResolutionState.pipe(Effect.withSpan("LockfileReader.state")),
    entries: (type) => lockfile.pipe(Effect.map((value) => lockEntries[type].entries(value))),
    entry: (type, name) =>
      lockfile.pipe(Effect.map((value) => lockEntries[type].entry(value, name))),
    acceptedEntry: (type, name, options) =>
      Effect.gen(function* () {
        const key =
          type === "mcp-server" ? yield* mcpConnectionKey(name, options) : Option.some(name);
        if (Option.isNone(key)) return Option.none();
        const accepted = yield* lockfile;
        options?.receiveLockfile?.(accepted);
        return lockEntries[type].entry(accepted, key.value);
      }),
  };
};

export const makeLockfileReader = (
  documents: WorkspaceDocumentsService,
  desiredState: DesiredStateReaderService,
  acceptedGraph?: DesiredStateGraph,
): LockfileReaderService => lockfileReaderOver(documents, desiredState, acceptedGraph, false);

export const LockfileReaderLive: Layer.Layer<
  LockfileReader,
  never,
  WorkspaceDocuments | DesiredStateReader
> = Layer.effect(
  LockfileReader,
  Effect.gen(function* () {
    return lockfileReaderOver(
      yield* WorkspaceDocuments,
      yield* DesiredStateReader,
      undefined,
      true,
    );
  }),
);

/** Strict persisted evidence, including absence, independent of pending logical lock rows. */
export const persistedWorkspaceLockfile = Effect.gen(function* () {
  yield* WorkspaceReads;
  const location = yield* WorkspaceLocation;
  const state = yield* stateLoadersFor(location, location.scope);
  return yield* state.lockfile;
});
