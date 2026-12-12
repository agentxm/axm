/** Workspace admission owns the guard, live mutation and independent durable readback. */
import * as Effect from "effect/Effect";
import {
  WorkspaceTransactionScope,
  type WorkspaceTransactionArgs,
} from "../../settlement/index.js";
import {
  WorkspaceOperations,
  type WorkspaceReads,
  independentWorkspaceReads,
} from "./workspace-operations.js";

/**
 * Guard the transition after admission and independently verify its durable result. Guard,
 * transition, validation and settlement failures propagate.
 */
export const runWorkspaceTransaction = <A, E, R, VerifyE = E, VerifyR = R, GuardE = E, GuardR = R>({
  precondition,
  transition,
  validate,
  ...claims
}: Omit<WorkspaceTransactionArgs<A, E, R>, "validate"> & {
  /** A decision made before admission that must still hold before the first write. */
  readonly precondition?: Effect.Effect<void, GuardE, GuardR>;
  readonly validate: (value: A) => Effect.Effect<void, VerifyE, VerifyR>;
}) =>
  Effect.gen(function* () {
    const scope = yield* WorkspaceTransactionScope;
    const reads = (yield* WorkspaceOperations)[independentWorkspaceReads];
    return yield* reads.live(
      scope.run<A, E | VerifyE | GuardE, R | Exclude<VerifyR | GuardR, WorkspaceReads>>({
        ...claims,
        transition:
          precondition === undefined
            ? transition
            : reads.verify(precondition).pipe(Effect.andThen(transition)),
        validate: (value) =>
          reads.verify(validate(value).pipe(Effect.withSpan("axm.verify.transaction"))),
      }),
    );
  });
