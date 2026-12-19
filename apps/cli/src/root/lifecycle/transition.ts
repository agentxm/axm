import * as Effect from "effect/Effect";
import {
  RegistryTransitionSchema,
  type RegistryTransition,
} from "@agentxm/workspace-features/publishing";
import { withLiveOperation } from "../../operation-lifecycle.js";
import { ExitCode } from "../../app-error/index.js";
import { emitResult, type Lines } from "../../screen/index.js";

/** All Registry writes settle from the disposition acknowledged by the Registry. */
export const runRegistryTransition = <A, E, R>(
  name: string,
  write: Effect.Effect<A, E, R>,
  present: (receipt: A) => { readonly transition: RegistryTransition; readonly human: () => Lines },
) =>
  Effect.gen(function* () {
    const { transition, human } = yield* withLiveOperation(
      { name, mode: "apply" },
      Effect.map(write, present),
      ({ transition }) => ({
        outcome: transition.disposition === "already-current" ? "no-op" : "applied",
        exitCode: ExitCode.Success,
      }),
    );
    yield* emitResult(transition, RegistryTransitionSchema, human);
  });
