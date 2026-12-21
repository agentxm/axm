---
type: requirement-spec
id: cli_instructions_status-reports-without-changing-state
verification:
  - name: "Platform checks in status-reports-without-changing-state.test.ts"
    source: ../../../../packages/core/workspace-features/src/configuration/instructions/status-reports-without-changing-state.test.ts
---

# Instruction-file status is inspected without changing workspace state

## Statement

When instruction-file management status is inspected, AXM shall report whether management is enabled and, when it is, the source file and the managed target for each configured agent together with stale owned aliases, and shall not change settings or instruction files. Enabled management with no source, relevant alias, recorded projection, or contribution evidence shall be settled without missing-source findings; actual missing required sources remain diagnostic.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)

## Rationale

A single instructions file can carry material owned by different people and tools. Their edits must remain distinguishable.

### Origin

Established as `cli/instructions/status-reports-without-changing-state`.

- Supersedes `cli/instructions/management-is-explicit`.

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
