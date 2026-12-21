---
type: requirement-spec
id: cli_instructions_disable_disable-is-idempotent
verification:
  - name: "Platform checks in disable-is-idempotent.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/instructions/disable-is-idempotent.test.ts
---

# Disabling already disabled instruction-file management is a successful no-op

## Statement

When instruction-file management is disabled while already disabled, AXM shall report a no-op outcome and shall not change settings.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)

## Rationale

A single instructions file can carry material owned by different people and tools. Their edits must remain distinguishable.

### Origin

Established as `cli/instructions/disable/disable-is-idempotent`.

- Supersedes `cli/instructions/management-is-explicit`.

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
