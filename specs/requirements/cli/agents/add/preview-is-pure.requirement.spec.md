---
type: requirement-spec
id: cli_agents_add_preview-is-pure
verification:
  - name: "Platform checks in add-preview-is-pure.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/membership/add-preview-is-pure.test.ts
---

# Agent add preview describes the new membership without changing any state

## Statement

When agents add runs in preview mode for a coding agent the workspace does not yet configure, it shall report the membership and realized outputs it would apply with a previewed outcome and shall not change settings, the lockfile, canonical content, or any agent's outputs.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/agents/add/preview-is-pure`.

- [`cli/agents/add/records-membership-and-realizes-outputs`](records-membership-and-realizes-outputs.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
