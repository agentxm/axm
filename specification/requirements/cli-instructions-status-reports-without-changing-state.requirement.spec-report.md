---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/instructions/status-reports-without-changing-state.requirement.spec.md#instruction-file-status-is-inspected-without-changing-workspace-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Instruction-file status is inspected without changing workspace state

## Statement

When instruction-file management status is inspected, AXM shall report whether management is enabled and, when it is, the source file and the managed target for each configured agent together with stale owned aliases, and shall not change settings or instruction files. Enabled management with no source, relevant alias, recorded projection, or contribution evidence shall be settled without missing-source findings; actual missing required sources remain diagnostic.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A single instructions file can carry material owned by different people and tools. Their edits must remain distinguishable.

### Origin

Established as `cli/instructions/status-reports-without-changing-state`.

- Supersedes `cli/instructions/management-is-explicit`.

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

## Verification

- [Platform checks in status-reports-without-changing-state.test.ts](<../../packages/core/workspace-features/src/configuration/instructions/status-reports-without-changing-state.test.ts>)

---

[View source](<../../specs/requirements/cli/instructions/status-reports-without-changing-state.requirement.spec.md#instruction-file-status-is-inspected-without-changing-workspace-state>)
