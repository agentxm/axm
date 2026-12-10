import type * as Effect from "effect/Effect";
import type * as Path from "effect/Path";
import type * as Scope from "effect/Scope";
import {
  workspaceQuery,
  prepareWorkspaceRead,
  type WorkspaceOperations,
  type WorkspaceReads,
} from "./workspace-operations.js";

type Demands = Scope.Scope | Path.Path | WorkspaceReads;
type Executed = Effect.Effect<"ready", "refused", Scope.Scope | Path.Path | WorkspaceOperations>;
type Query = ReturnType<typeof workspaceQuery<"ready", "refused", Demands>>;
type Prepare = ReturnType<typeof prepareWorkspaceRead<"ready", "refused", Demands>>;

// Check both directions so silently erasing a caller-owned requirement fails typecheck.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const _query = true satisfies Same<Query, Executed>;
const _preparation = true satisfies Same<Prepare, Executed>;
export type ExecutionContract = [typeof _query, typeof _preparation];
