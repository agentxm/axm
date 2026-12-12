import type * as FileSystem from "effect/FileSystem";
import type { PlatformError } from "effect/PlatformError";
import * as Scope from "effect/Scope";
import * as Option from "effect/Option";
import type * as Path from "effect/Path";
import type { ContentReadPolicy } from "./verified-file-reads.js";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Function from "effect/Function";

export type WorkspaceReadMode = "documents" | "observations";
/** A publication opens an independent observation on its live source for selection and assembly. */
type WorkspacePreparation = WorkspaceReadMode | "live-source";

/** The executing segment supplies this capability while the caller retains its Scope. */
export class WorkspaceReads extends Context.Service<
  WorkspaceReads,
  { readonly mode: WorkspaceReadMode }
>()("@agentxm/workspace-kernel/workspace-state/workspace/workspace-operations/WorkspaceReads") {}

type ReadOperation = <A, E, R>(
  program: Effect.Effect<A, E, R>,
) => Effect.Effect<A, E, Exclude<R, WorkspaceReads>>;

interface Preparation {
  readonly workspace: object;
  readonly resourceScope: () => Scope.Scope | undefined;
}

const CurrentPreparation = Context.Reference<Preparation | undefined>(
  "@agentxm/workspace-kernel/workspace-state/CurrentPreparation",
  { defaultValue: () => undefined },
);

/** Retained acquisitions borrow the original caller's Scope. Their lookup ends when
 * preparation exits, even when a resource must survive for a longer-lived caller. */
export const withPreparationResources = <A, E, R>(
  workspace: object,
  body: Effect.Effect<A, E, R>,
) =>
  Effect.gen(function* () {
    const inherited = yield* CurrentPreparation;
    if (inherited?.workspace === workspace && inherited.resourceScope() !== undefined)
      return yield* body;
    const caller = yield* Effect.serviceOption(Scope.Scope);
    if (Option.isNone(caller))
      return yield* Effect.provideService(body, CurrentPreparation, undefined);
    let scope: Scope.Scope | undefined = caller.value;
    return yield* Effect.provideService(body, CurrentPreparation, {
      workspace,
      resourceScope: () => scope,
    }).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          scope = undefined;
        }),
      ),
    );
  });

/** Allocate a domain's resource lookup only on first demand within one preparation. */
export const makePreparationResource = <A extends object>(make: (scope: Scope.Scope) => A) => {
  const resources = new WeakMap<Preparation, A>();
  return Effect.map(CurrentPreparation, (owner) => {
    const scope = owner?.resourceScope();
    if (!owner || !scope) return undefined;
    let resource = resources.get(owner);
    if (!resource) {
      resource = make(scope);
      resources.set(owner, resource);
    }
    return resource;
  });
};

/** Private protocol of the admission and verification owners. */
export const independentWorkspaceReads = Symbol("independent workspace reads");

export class WorkspaceOperations extends Context.Service<
  WorkspaceOperations,
  {
    readonly query: <A, E, R>(
      program: Effect.Effect<A, E, R>,
      content?: ContentReadPolicy,
    ) => Effect.Effect<A, E, Exclude<R, WorkspaceReads>>;
    readonly prepare: <A, E, R>(
      mode: WorkspacePreparation,
      program: Effect.Effect<A, E, R>,
    ) => Effect.Effect<A, E, Exclude<R, WorkspaceReads>>;
    /** Conversion writes a newly allocated temporary directory through the acquisition filesystem.
     * Its lifetime is the caller's Scope, independently of the workspace read extent. */
    readonly stagePackage: <A, E, R, F>(
      populate: (directory: string) => Effect.Effect<A, E, R>,
      allocationFailure: (cause: PlatformError) => F,
    ) => Effect.Effect<A, E | F, R | FileSystem.FileSystem | Path.Path | Scope.Scope>;
    readonly [independentWorkspaceReads]: {
      readonly verify: ReadOperation;
      readonly live: <A, E, R>(program: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>;
    };
  }
>()(
  "@agentxm/workspace-kernel/workspace-state/workspace/workspace-operations/WorkspaceOperations",
) {}

/** Join the current observation phase or open one for the query, preserving its error channel. */
export const workspaceQuery = <A, E, R>(program: Effect.Effect<A, E, R>) =>
  Effect.flatMap(WorkspaceOperations, (operations) => operations.query(program));

/**
 * Supply the workspace read phase while preparing a decision. The caller owns the
 * resource scope and any failures from the program. Choose `documents` for settings
 * and lockfile reads, `observations` for shared filesystem observations, or
 * `live-source` to select publication inputs independently of the enclosing phase.
 *
 * @example
 * ```ts
 * import { prepareWorkspaceRead, WorkspaceReads } from "@agentxm/workspace-kernel/workspace-state"
 * import * as Effect from "effect/Effect"
 *
 * const mode = Effect.map(WorkspaceReads, (reads) => reads.mode)
 * const direct = prepareWorkspaceRead(mode, "documents")
 * const piped = mode.pipe(prepareWorkspaceRead("observations"))
 * ```
 */
export const prepareWorkspaceRead: {
  (
    mode: WorkspacePreparation,
  ): <A, E, R>(
    self: Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E, WorkspaceOperations | Exclude<R, WorkspaceReads>>;
  <A, E, R>(
    self: Effect.Effect<A, E, R>,
    mode: WorkspacePreparation,
  ): Effect.Effect<A, E, WorkspaceOperations | Exclude<R, WorkspaceReads>>;
} = Function.dual(2, <A, E, R>(self: Effect.Effect<A, E, R>, mode: WorkspacePreparation) =>
  Effect.flatMap(WorkspaceOperations, (operations) => operations.prepare(mode, self)),
);

/** Read independently of retained observations and propagate the verification program's failure. */
export const verifyWorkspaceRead = <A, E, R>(program: Effect.Effect<A, E, R>) =>
  Effect.flatMap(WorkspaceOperations, (operations) =>
    operations[independentWorkspaceReads].verify(program),
  );

/** Suspend observation reuse while the supplied program acts on live state. */
export const withLiveWorkspaceObservations = <A, E, R>(program: Effect.Effect<A, E, R>) =>
  Effect.flatMap(WorkspaceOperations, (operations) =>
    operations[independentWorkspaceReads].live(program),
  );

/** Request the same workspace query, with content identity checks and change reporting on file demand. */
export const workspaceContentQuery =
  (policy: ContentReadPolicy) =>
  <A, E, R>(body: Effect.Effect<A, E, R>) =>
    Effect.flatMap(WorkspaceOperations, (operations) => operations.query(body, policy));
