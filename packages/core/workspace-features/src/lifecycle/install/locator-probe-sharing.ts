/**
 * Serving a locator's type probes of one local path from one broad walk.
 *
 * A root locator install that names no type opens the source once for every
 * installable type, each asking for that type alone. A broad walk of the same
 * tree finds each type's packages in the same order, and every failure a
 * typed walk can raise is also raised by the broad one, so a successful broad
 * walk answers every unfiltered typed question. Only expected source failures
 * justify falling back to separate walks. Defects and interruptions propagate,
 * including those alongside an expected failure.
 */

import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import type { FindOptions } from "@agentxm/extension-model/unstable/sources/source-host-provider";
import type { SourceHostProvidersService } from "@agentxm/workspace-kernel/sources";

/** Only a question the broad walk answers by type alone is served from it. */
const answeredByBroadWalk = (
  options: FindOptions,
  accepted: Parameters<SourceHostProvidersService["find"]>[2],
): boolean =>
  options.type !== "*" &&
  options.names.length === 0 &&
  Option.isNone(options.owner) &&
  accepted === undefined;

/** Project one broad provider result into the type requested by each locator probe. */
export const locatorProbeSources = (
  sources: SourceHostProvidersService,
): SourceHostProvidersService => ({
  ...sources,
  find: (source, options, accepted) =>
    source.type === "local" && answeredByBroadWalk(options, accepted)
      ? sources.find(source, { ...options, type: "*" }).pipe(
          Effect.matchCauseEffect({
            onFailure: (cause) =>
              cause.reasons.length > 0 && cause.reasons.every(Cause.isFailReason)
                ? sources.find(source, options, accepted)
                : Effect.failCause(cause),
            onSuccess: (refs) => Effect.succeed(refs.filter((ref) => ref.type === options.type)),
          }),
        )
      : sources.find(source, options, accepted),
});
