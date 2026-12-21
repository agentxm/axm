---
type: requirement-spec
id: cli_instructions_enable_enable-is-idempotent
verification:
  - name: "Platform checks in enable-is-idempotent.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/instructions/enable-is-idempotent.test.ts
---

# Enabling the same instruction configuration is a successful no-op

## Statement

When instruction-file management is enabled with the already-current source file and ignore policy, AXM shall report a no-op and leave settings, source content, aliases and ignore entries unchanged.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A single instructions file can carry material owned by different people and tools. Their edits must remain distinguishable.

### Origin

Established as `cli/instructions/enable/enable-is-idempotent`.

- [`packages/core/workspace-features/src/configuration/instructions/manage-instructions.ts`](../../../../../packages/core/workspace-features/src/configuration/instructions/manage-instructions.ts)

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
