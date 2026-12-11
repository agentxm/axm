import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import {
  activeInstructionsConfig,
  type InstructionMaintenanceFailure,
  instructionReconciliationReadiness,
  observeInstructions,
} from "@agentxm/workspace-kernel/projection";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";

const read = Effect.gen(function* () {
  const config = yield* activeInstructionsConfig();
  if (Option.isNone(config)) return Option.none<InstructionMaintenanceFailure>();
  const snapshot = yield* observeInstructions({ config: config.value });
  const location = yield* WorkspaceLocation;
  return yield* instructionReconciliationReadiness({ snapshot, workspaceRoot: location.baseDir });
});

const InstructionReadiness = Context.Reference<typeof read>(
  "@agentxm/workspace-features/lifecycle/InstructionReadiness",
  { defaultValue: () => read },
);

export const instructionReadiness = Effect.flatten(InstructionReadiness);

/** Settlement and acquisition consult one lazy read during configured preparation. */
export const withPreparedInstructionReadiness = Effect.provideServiceEffect(
  InstructionReadiness,
  Effect.cached(read),
);
