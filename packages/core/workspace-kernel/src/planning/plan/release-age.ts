import { unitIdOf, type Plan, type ReleaseAgeOperationEvidence } from "../../operations/index.js";
import {
  registryEntrySelects,
  retainedPackageBindings,
  retainedPackageKeyForRef,
  type Lockfile,
} from "../../workspace-state/index.js";

/**
 * Bind resolver decisions to the final units that would accept a new release.
 * One closure can supply many packages, and several owners can supply the same
 * package. A repair, reinstall or new owner of an accepted release admits none.
 * Rebind after composition because a child can become part of an atomic unit.
 */
export const bindReleaseAgeProposals = (
  evidence: ReleaseAgeOperationEvidence,
  jobs: Plan<unknown, unknown>["jobs"],
  lockfile: Lockfile,
): ReleaseAgeOperationEvidence => {
  const accepted = new Map(
    retainedPackageBindings(lockfile).map(({ packageKey, entry }) => [packageKey, entry] as const),
  );
  const proposals = new Map<string, Set<string>>();
  const release = (packageKey: string, version: string) => JSON.stringify([packageKey, version]);
  for (const job of jobs) {
    for (const step of job.steps) {
      if (step.readiness === "error") continue;
      for (const { ref } of step.packageSources ?? []) {
        if (ref.refType !== "registry") continue;
        const key = retainedPackageKeyForRef(ref);
        const existing = accepted.get(key);
        if (existing !== undefined && registryEntrySelects(existing, ref)) continue;
        const id = release(key, ref.version);
        const owners = proposals.get(id) ?? new Set<string>();
        owners.add(unitIdOf(step));
        proposals.set(id, owners);
      }
    }
  }
  return {
    ...evidence,
    bypasses: evidence.bypasses.map((record) => ({
      ...record,
      proposedBy: [...(proposals.get(release(record.packageKey, record.candidateVersion)) ?? [])],
    })),
  };
};
