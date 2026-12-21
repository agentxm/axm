---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/instructions/enable/enable-is-idempotent.requirement.spec.md#enabling-the-same-instruction-configuration-is-a-successful-no-op"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Enabling the same instruction configuration is a successful no-op

## Statement

When instruction-file management is enabled with the already-current source file and ignore policy, AXM shall report a no-op and leave settings, source content, aliases and ignore entries unchanged.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A single instructions file can carry material owned by different people and tools. Their edits must remain distinguishable.

### Origin

Established as `cli/instructions/enable/enable-is-idempotent`.

- [`packages/core/workspace-features/src/configuration/instructions/manage-instructions.ts`](<../../packages/core/workspace-features/src/configuration/instructions/manage-instructions.ts>)

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

## Verification

- [Platform checks in enable-is-idempotent.test.ts](<../../packages/core/workspace-features/src/configuration/instructions/enable-is-idempotent.test.ts>)

---

[View source](<../../specs/requirements/cli/instructions/enable/enable-is-idempotent.requirement.spec.md#enabling-the-same-instruction-configuration-is-a-successful-no-op>)
