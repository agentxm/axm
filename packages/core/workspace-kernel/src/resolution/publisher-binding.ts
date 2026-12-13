/**
 * Publisher binding trust classification.
 *
 * A Registry resolution binds a publisher identity. When an operation
 * proposes to replace an already accepted binding for the same configured
 * extension with a different one, that transition is a trust decision a
 * person makes at a prompt: no flag and no unattended mode can approve it.
 * Every route that can replace an accepted binding — root and type update
 * forms, reinstall and re-resolution, and pack closures — classifies the
 * transition from the structured accepted and proposed identities here, so
 * the same rule holds everywhere the transition can occur.
 *
 * A first acceptance is not a change, and an integrity mismatch while
 * reacquiring the same accepted identity remains a hard failure elsewhere.
 *
 * Classification is all this module does: shaping the resulting plan risk
 * condition belongs to the feature that owns the plan.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Option from "effect/Option";

import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import {
  type ExtensionType,
  toExtensionTypePlural,
} from "@agentxm/extension-model/unstable/extensions";
import type { PlannedPackageSource } from "../operations/index.js";

export interface PublisherBindingTransition {
  readonly extensionType: ExtensionType;
  /** The configured (local) name whose accepted resolution changes publisher. */
  readonly target: string;
  readonly owner: string;
  readonly packageName: string;
  /** The accepted publisher binding being replaced. */
  readonly accepted: string;
  /** The publisher binding the operation proposes to accept. */
  readonly proposed: string;
}

/**
 * Classify one proposed acceptance against the accepted resolution for the
 * same configured target. Only a Registry binding replacing a different
 * Registry binding is a publisher change.
 */
export const classifyPublisherBindingTransition = ({
  accepted,
  proposed: { ref, target },
}: {
  readonly accepted: Option.Option<ExtensionRef>;
  readonly proposed: PlannedPackageSource;
}): Option.Option<PublisherBindingTransition> =>
  Option.flatMap(accepted, (previous) =>
    ref.refType === "registry" &&
    previous.refType === "registry" &&
    previous.type === ref.type &&
    previous.publisherBindingId !== ref.publisherBindingId
      ? Option.some({
          extensionType: ref.type,
          target,
          owner: ref.owner,
          packageName: ref.name,
          accepted: previous.publisherBindingId,
          proposed: ref.publisherBindingId,
        })
      : Option.none(),
  );

/** The identity sentence a transition names in operator-facing wording. */
export const describePublisherBindingTransition = (
  transition: PublisherBindingTransition,
): string =>
  `${transition.owner}/${toExtensionTypePlural(transition.extensionType)}/${transition.packageName}`;

/** The warning a step carries when its acceptance changes publisher. */
export const publisherTransitionWarning = (transition: PublisherBindingTransition): string =>
  `Publisher identity changed (${transition.accepted} → ${transition.proposed}); confirm only if you trust the current publisher`;
