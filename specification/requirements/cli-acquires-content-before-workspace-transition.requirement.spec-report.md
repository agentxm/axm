---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/acquires-content-before-workspace-transition.requirement.spec.md#a-workspace-transition-never-waits-for-remote-package-bytes"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A workspace transition never waits for remote package bytes

## Statement

For an install or configured sync, AXM shall acquire remote package content before holding the workspace transition, so no Registry archive or Git fetch request occurs while that transition is held.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/acquires-content-before-workspace-transition`.

- [`docs/architecture/workspace/execution.md`](<../../docs/architecture/workspace/execution.md>)

## Evidence

Process checks using example (per-change).

The real CLI process and controlled Registry and Git transports make each remote request and the on-disk workspace lock observable at the same instant.

## Verification

- [Process checks in acquires-content-before-workspace-transition.e2e.test.ts](<../../apps/cli-e2e/src/acquires-content-before-workspace-transition.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/acquires-content-before-workspace-transition.requirement.spec.md#a-workspace-transition-never-waits-for-remote-package-bytes>)
