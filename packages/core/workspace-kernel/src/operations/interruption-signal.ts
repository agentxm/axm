/**
 * Interruption-signal source port.
 *
 * The process-entry adapter records which signal requested termination; the
 * kernel reads that fact through this port when it resolves an interrupted
 * apply. When no source is provided, the kernel assumes SIGINT.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as ServiceMap from "effect/Context";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

export interface InterruptionSignalSourceService {
  readonly requestedSignal: () => "SIGINT" | "SIGTERM" | undefined;
}

export class InterruptionSignalSource extends ServiceMap.Service<
  InterruptionSignalSource,
  InterruptionSignalSourceService
>()("@agentxm/workspace-kernel/operations/interruption-signal/InterruptionSignalSource") {}

/** Read the invocation's signal at interruption time. Direct library calls default to SIGINT. */
export const requestedInterruptionSignal: Effect.Effect<"SIGINT" | "SIGTERM"> = Effect.map(
  Effect.serviceOption(InterruptionSignalSource),
  (source) => Option.getOrUndefined(source)?.requestedSignal() ?? "SIGINT",
);
