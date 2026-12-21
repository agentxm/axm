---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/skills/install/retains-pinned-source-packages.requirement.spec.md#pinned-source-layouts-retain-one-complete-package-at-their-source-address"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Pinned source layouts retain one complete package at their source address

## Statement

For the pinned Basecamp and Matt Pocock plugin layouts and native spot-spew layout, selected skills shall retain the complete package once at its host and repository path, activate only selected components, restore the shared accepted snapshot with one acquisition, and retire that package only after its last consumer is removed.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A skill can have several consumers. The author needs to keep its intended meaning across their different native surfaces.

### Origin

Established as `cli/skills/install/retains-pinned-source-packages`.

- [`cli/skills/install/retains-plugin-package-context`](<cli-skills-install-retains-plugin-package-context.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Recorded pinned layout facts and synthetic bodies travel through real local Git acquisition, filesystem retention, native projection, sync, and removal; the same package boundaries also verify placement for the recorded public source URLs.

## Verification

- [Platform checks in retains-pinned-source-packages.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/skills/retains-pinned-source-packages.test.ts>)

---

[View source](<../../specs/requirements/cli/skills/install/retains-pinned-source-packages.requirement.spec.md#pinned-source-layouts-retain-one-complete-package-at-their-source-address>)
