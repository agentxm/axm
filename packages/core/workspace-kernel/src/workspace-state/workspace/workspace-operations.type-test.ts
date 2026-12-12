import type * as Effect from "effect/Effect";
import type * as Path from "effect/Path";
import type * as Scope from "effect/Scope";
import {
  workspaceQuery,
  prepareWorkspaceRead,
  type WorkspaceOperations,
  type WorkspaceReads,
} from "../index.js";

type Demands = Scope.Scope | Path.Path | WorkspaceReads;
type Executed = Effect.Effect<"ready", "refused", Scope.Scope | Path.Path | WorkspaceOperations>;
type Query = ReturnType<typeof workspaceQuery<"ready", "refused", Demands>>;
declare const read: Effect.Effect<"ready", "refused", Demands>;
const direct = prepareWorkspaceRead(read, "documents");
const piped = read.pipe(prepareWorkspaceRead("observations"));
// @ts-expect-error The mode is never the data argument.
prepareWorkspaceRead("documents", read);
// @ts-expect-error Verification owns its independent read boundary.
prepareWorkspaceRead("verification");

// Check both directions so silently erasing a caller-owned requirement fails typecheck.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const _query = true satisfies Same<Query, Executed>;
const _direct = true satisfies Same<typeof direct, Executed>;
const _piped = true satisfies Same<typeof piped, Executed>;
export type ExecutionContract = [typeof _query, typeof _direct, typeof _piped];
