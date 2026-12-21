---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/instructions/disable/disable-is-idempotent.requirement.spec.md#disabling-already-disabled-instruction-file-management-is-a-successful-no-op"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Disabling already disabled instruction-file management is a successful no-op

## Statement

When instruction-file management is disabled while already disabled, AXM shall report a no-op outcome and shall not change settings.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A single instructions file can carry material owned by different people and tools. Their edits must remain distinguishable.

### Origin

Established as `cli/instructions/disable/disable-is-idempotent`.

- Supersedes `cli/instructions/management-is-explicit`.

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

## Verification

- [Platform checks in disable-is-idempotent.test.ts](<../../packages/core/workspace-features/src/configuration/instructions/disable-is-idempotent.test.ts>)

---

[View source](<../../specs/requirements/cli/instructions/disable/disable-is-idempotent.requirement.spec.md#disabling-already-disabled-instruction-file-management-is-a-successful-no-op>)
