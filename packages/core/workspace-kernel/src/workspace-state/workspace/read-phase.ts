/** Operation-local observations. Publication owners always use their live I/O. */
import { digestAdmittedText } from "../../locations/index.js";
import type { WorkspaceReadModel } from "../observed/model-contract.js";
import type { ContentEvidence } from "./verified-file-reads.js";
import * as Context from "effect/Context";
import * as FileSystem from "effect/FileSystem";
import * as Effect from "effect/Effect";
import * as Path from "effect/Path";
import * as Option from "effect/Option";
import type {
  WorkspaceReadViewReaders,
  StateCellPaths,
  WorkspaceRecordsService,
} from "./read-contracts.js";

import type { WorkspaceDocumentsService } from "./documents.js";
import type { ScopedStateLoaders } from "../observed/state.js";
import type { WorkspaceRootEscape } from "../observed/errors.js";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";

export type WorkspaceReadPhaseEnd = "mutation" | "phase-exit" | "changed-input";

export interface WorkspaceReadPhase {
  readonly location: StateCellPaths;
  readonly observations: boolean;
  /** Confirm a complete authored-root validation against this physical read phase. */
  readonly confirmAuthoredRoot?: (root: string) => Effect.Effect<boolean>;
  readonly readModel: Effect.Effect<WorkspaceReadModel, WorkspaceRootEscape>;
  readonly stateLoaders: (
    scope: WorkspaceScope,
  ) => Effect.Effect<ScopedStateLoaders, WorkspaceRootEscape>;
  readonly fileSystem: FileSystem.FileSystem;
  readonly readers: WorkspaceReadViewReaders;
  readonly documents?: Pick<
    WorkspaceDocumentsService,
    "settings" | "acceptedResolutions" | "acceptedResolutionState"
  >;
  readonly records: WorkspaceRecordsService;
  /** Source identity used to compare observations bound to different ports. */
  readonly sourceFileSystem: object;
  readonly path: Path.Path;
  readonly isActive: () => boolean;
  readonly endedBy: () => WorkspaceReadPhaseEnd | undefined;
}

/** A stable segment issued by the current operation after a prerequisite finishes. */
export interface PreparedReadSegment {
  readonly phase: WorkspaceReadPhaseState;
  readonly run: <A, E, R>(body: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
  readonly onRetire: (release: () => void) => void;
}

export interface WorkspaceReadSegments {
  readonly accepts: (fs: FileSystem.FileSystem | undefined, path: Path.Path | undefined) => boolean;
  readonly current: () => PreparedReadSegment | undefined;
  /** Provider reads begin a new generation unless the caller still holds the open one. */
  readonly resume: (
    confirm?: WorkspaceReadPhaseState,
    providerReads?: "held",
  ) => Effect.Effect<PreparedReadSegment | undefined>;
  readonly serialize: <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
  readonly onExit: (release: () => void) => void;
  readonly finish: (reason?: "changed-input" | "phase-exit") => void;
}

export interface WorkspaceReadPhaseState extends WorkspaceReadPhase {
  readonly segments?: WorkspaceReadSegments;
  readonly confirmedContent?: () => ContentEvidence;
  readonly sourceFileSystem: FileSystem.FileSystem;
  readonly successor?: () =>
    | {
        readonly phase: WorkspaceReadPhaseState;
        readonly run: <A, E, R>(body: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
      }
    | undefined;
  readonly retireProviderReads: Effect.Effect<void>;
  readonly onRetire: (release: () => void) => void;
  readonly close: (reason?: WorkspaceReadPhaseEnd) => void;
}

/** Providers resolve this at execution time, never while building their layer. */
export const CurrentWorkspaceReadPhase = Context.Reference<WorkspaceReadPhaseState | undefined>(
  "@agentxm/workspace-kernel/CurrentWorkspaceReadPhase",
  { defaultValue: () => undefined },
);

/** Consumers can compare evidence and inspect its lifetime. Only execution controls the phase. */
export const currentWorkspaceReadPhase: Effect.Effect<WorkspaceReadPhase | undefined> = Effect.map(
  CurrentWorkspaceReadPhase,
  (phase) => phase,
);

/** Select only the executing workspace's active observations; expired ports are never authority. */
export const workspaceReadPhaseFor = (
  location: StateCellPaths,
): Effect.Effect<WorkspaceReadPhase | undefined> =>
  Effect.gen(function* () {
    const phase = yield* CurrentWorkspaceReadPhase;
    if (!phase || phase.location !== location) return undefined;
    const fs = Option.getOrUndefined(yield* Effect.serviceOption(FileSystem.FileSystem));
    const path = Option.getOrUndefined(yield* Effect.serviceOption(Path.Path));
    return (fs === undefined || fs === phase.fileSystem) &&
      (path === undefined || path === phase.path)
      ? phase.isActive()
        ? phase
        : phase.successor?.()?.phase
      : undefined;
  });

/** Match already-read text to admitted or published bytes on the same physical port.
 * The observer's source can satisfy this digest lookup, never another read. */
export const digestSelectedWorkspaceText = (
  port: FileSystem.FileSystem,
  file: string,
  material: string,
  calculate: Effect.Effect<string>,
) =>
  Effect.gen(function* () {
    const phase = yield* CurrentWorkspaceReadPhase;
    const path = Option.getOrUndefined(yield* Effect.serviceOption(Path.Path));
    const source =
      phase?.isActive() &&
      phase.fileSystem === port &&
      phase.location.observationView?.kind !== "git-index" &&
      phase.path === path
        ? phase.sourceFileSystem
        : port;
    return yield* digestAdmittedText(source, file, material, calculate);
  });

/** Integrity protocols confirm each byte capture against its original, selected source port. */
export const readWorkspaceSourceBytes = (file: string) =>
  Effect.gen(function* () {
    const port = yield* FileSystem.FileSystem;
    const phase = yield* CurrentWorkspaceReadPhase;
    const source = phase?.fileSystem === port ? phase.sourceFileSystem : port;
    return yield* source.readFile(file);
  });

/** Only the operation can reopen a stable segment following a mutating prerequisite. */
export const makeWorkspaceObservationPrerequisite = <Capability, Failure>() => {
  type Ready = { readonly value: Capability; readonly segment: PreparedReadSegment | undefined };
  const operations = new WeakMap<
    WorkspaceReadSegments,
    Map<string, Effect.Effect<Ready, Failure>>
  >();
  return <A, E, R, P>(
    key: string,
    acquire: Effect.Effect<Capability, Failure, P>,
    use: (value: Capability) => Effect.Effect<A, E, R>,
  ) =>
    Effect.gen(function* () {
      const operation = (yield* CurrentWorkspaceReadPhase)?.segments;
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      if (!operation?.accepts(fs, path)) return yield* Effect.flatMap(acquire, use);
      let cells = operations.get(operation);
      if (cells === undefined) {
        cells = new Map();
        operations.set(operation, cells);
        operation.onExit(() => operations.delete(operation));
      }
      const table = cells;
      let cell = table.get(key);
      if (cell === undefined) {
        const context = yield* Effect.context<P>();
        const load = yield* Effect.cached(
          operation.serialize(
            Effect.suspend(() => {
              // The operation owns this write: workspace reads end first, open provider reads continue.
              const held = operation.current()?.phase;
              held?.close("mutation");
              return Effect.gen(function* () {
                const value = yield* Effect.provideContext(acquire, context);
                const segment = yield* operation.resume(undefined, held && "held");
                segment?.onRetire(() => table.delete(key));
                return { value, segment };
              }).pipe(
                Effect.onError(() => {
                  table.delete(key);
                  return held?.retireProviderReads ?? Effect.void;
                }),
              );
            }),
          ),
        );
        cell = table.get(key) ?? load;
        table.set(key, cell);
      }
      const { value, segment } = yield* cell;
      return yield* segment === undefined ? use(value) : segment.run(use(value));
    });
};
