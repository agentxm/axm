import type * as Effect from "effect/Effect";
import type * as Path from "effect/Path";
import type * as Scope from "effect/Scope";
import {
  type DesiredStateGraph,
  type DesiredStateReader,
  type WorkspaceStateReadFailure,
  workspaceQuery,
  prepareWorkspaceRead,
  type WorkspaceOperations,
  type WorkspaceReads,
} from "../index.js";

type Demands = Scope.Scope | Path.Path | WorkspaceReads;
type Executed = Effect.Effect<"ready", "refused", Scope.Scope | Path.Path | WorkspaceOperations>;
type Query = ReturnType<typeof workspaceQuery<"ready", "refused", Demands>>;
declare const read: Effect.Effect<"ready", "refused", Demands>;
const _direct = prepareWorkspaceRead(read, "documents");
const _piped = read.pipe(prepareWorkspaceRead("observations"));
// @ts-expect-error The mode is never the data argument.
void prepareWorkspaceRead("documents", read);
// @ts-expect-error Verification owns its independent read boundary.
void prepareWorkspaceRead("verification");

// Check both directions so silently erasing a caller-owned requirement fails typecheck.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Check<T extends true> = T;
export type ExecutionContract = [
  Check<
    Same<
      typeof DesiredStateReader.graph,
      Effect.Effect<DesiredStateGraph, WorkspaceStateReadFailure, DesiredStateReader>
    >
  >,
  Check<Same<Effect.Services<typeof DesiredStateReader.evaluation>, DesiredStateReader>>,
  Check<Same<Effect.Success<typeof DesiredStateReader.evaluation>["graph"], DesiredStateGraph>>,
  Check<Same<Query, Executed>>,
  Check<Same<typeof _direct, Executed>>,
  Check<Same<typeof _piped, Executed>>,
];
