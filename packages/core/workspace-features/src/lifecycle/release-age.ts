import type { Plan } from "@agentxm/workspace-kernel/operations";
import { normalizeReleaseAgeRecords } from "@agentxm/workspace-kernel/resolution";

/** Merge all resolver evidence before unit binding and candidate sealing. */
export const withReleaseAge = <R>(plan: Plan<R>, evidence: Plan<R>["releaseAge"]): Plan<R> =>
  evidence === undefined
    ? plan
    : {
        ...plan,
        releaseAge: {
          evaluatedAt: evidence.evaluatedAt,
          holdbacks: normalizeReleaseAgeRecords([
            ...evidence.holdbacks,
            ...(plan.releaseAge?.holdbacks ?? []),
          ]),
          bypasses: normalizeReleaseAgeRecords([
            ...evidence.bypasses,
            ...(plan.releaseAge?.bypasses ?? []),
          ]),
        },
      };
