---
type: requirement-spec
id: cli_agents_remove_preview-is-pure
verification:
  - name: "Platform checks in remove-preview-is-pure.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/membership/remove-preview-is-pure.test.ts
---

# Agent remove preview describes the departure without changing any state

## Statement

When agents remove runs in preview mode for a configured coding agent, it shall report the membership and owned outputs it would remove with a previewed outcome and shall not change settings, the lockfile, canonical content, or any agent's outputs.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/agents/remove/preview-is-pure`.

- [`cli/agents/remove/removes-membership-and-owned-outputs`](removes-membership-and-owned-outputs.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
