/**
 * Why a targeted update may not proceed, said once.
 *
 * Every reason a named update is refused is a fact about the workspace, not
 * about the command that asked: the extension is not desired, the entry is
 * turned off, a Pack owns the constraint the request would fork, the Pack
 * graph cannot prove ownership, the declared constraints do not intersect,
 * the source is the copy embedded in this executable, the source is
 * workspace-authored, or the ownership context went stale under the
 * transition. The sentence and the blocking class belong here so preview,
 * apply, and machine output all report the same refusal.
 *
 * What a person should type next is the application's to render: the blocker
 * travels as `blocking.reference`, and the adapter maps it to the command it
 * knows how to spell.
 *
 * @experimental This API is unstable and may change without notice.
 */

import type {
  TargetedUpdateBlocker,
  TargetedUpdatePublicContext,
} from "@agentxm/workspace-kernel/resolution";
import type { BlockingClass } from "@agentxm/workspace-kernel/operations";

import { TARGETED_UPDATE_STALE_DETAIL } from "./targeted-plan.js";

/** The refusal sentence for one classified blocker. */
export const blockerDetail = (context: TargetedUpdatePublicContext): string => {
  const withRelevantProblems = (detail: string): string =>
    context.relevantProblems.length === 0
      ? detail
      : `${detail}. ${context.relevantProblems.join("; ")}`;

  if (context.blocker === undefined) {
    return `Update ${context.target.fqn} is blocked`;
  }

  switch (context.blocker) {
    case "not-desired":
      return `${context.target.fqn} is not configured in this workspace`;
    case "disabled":
      return `${context.target.fqn} is disabled in this workspace`;
    case "pack-owned-constraint":
      return `A pack supplies ${context.target.fqn}. Specifying a version range would add it to your workspace separately`;
    case "incomplete-graph":
      return withRelevantProblems(
        `AXM couldn't determine which packs require ${context.target.fqn}`,
      );
    case "constraint-conflict":
      return withRelevantProblems(
        `No version of ${context.target.fqn} satisfies all the version requirements`,
      );
    case "bundled-source":
      return `${context.target.fqn} is bundled with this version of AXM and can't be updated from the registry`;
    case "source-authority":
      return `AXM couldn't identify a single registry source for ${context.target.fqn}`;
    case "stale-plan":
      return TARGETED_UPDATE_STALE_DETAIL;
  }
};

/**
 * Which kind of blocking a refusal is: a policy the workspace chose to
 * enforce, a precondition the workspace does not meet, or an answer that went
 * out of date.
 */
export const blockerClass = (blocker: TargetedUpdateBlocker | undefined): BlockingClass => {
  switch (blocker) {
    case "pack-owned-constraint":
    case "bundled-source":
    case "source-authority":
      return "policy-excluded";
    case "stale-plan":
      return "stale-candidate";
    default:
      return "precondition-unmet";
  }
};

/** The ownership context a stale outcome reports: nothing moved. */
export const staleOutputContext = (
  context: TargetedUpdatePublicContext,
): TargetedUpdatePublicContext => ({
  ...context,
  authority: "blocked",
  blocker: "stale-plan",
  effects: {
    settings: "unchanged",
    acceptedResolution: "unchanged",
    canonical: "unchanged",
    managedOutputs: "unchanged",
    packRoot: "unchanged",
    packManifest: "unchanged",
  },
});
