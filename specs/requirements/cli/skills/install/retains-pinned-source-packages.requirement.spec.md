---
type: requirement-spec
id: cli_skills_install_retains-pinned-source-packages
verification:
  - name: "Platform checks in retains-pinned-source-packages.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/install/skills/retains-pinned-source-packages.test.ts
---

# Pinned source layouts retain one complete package at their source address

## Statement

For the pinned Basecamp and Matt Pocock plugin layouts and native spot-spew layout, selected skills shall retain the complete package once at its host and repository path, activate only selected components, restore the shared accepted snapshot with one acquisition, and retire that package only after its last consumer is removed.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../../axm.system.spec.md#extension-adoption)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Trustworthy distribution](../../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A skill can have several consumers. The author needs to keep its intended meaning across their different native surfaces.

### Origin

Established as `cli/skills/install/retains-pinned-source-packages`.

- [`cli/skills/install/retains-plugin-package-context`](retains-plugin-package-context.requirement.spec.md)

## Evidence

Platform checks using example, decision-table (per-change).

Recorded pinned layout facts and synthetic bodies travel through real local Git acquisition, filesystem retention, native projection, sync, and removal; the same package boundaries also verify placement for the recorded public source URLs.
