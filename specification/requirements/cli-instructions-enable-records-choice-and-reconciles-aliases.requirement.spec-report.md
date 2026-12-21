---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/instructions/enable/records-choice-and-reconciles-aliases.requirement.spec.md#enabling-instruction-file-management-records-the-explicit-choice-and-reconciles-aliases-together"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Enabling instruction-file management records the explicit choice and reconciles aliases together

## Statement

When instruction-file management is enabled, AXM shall record the explicit choice and its source file in axm.json and shall reconcile the alias files and ignore regions it owns in the same operation. Without source, alias, recorded projection, or real contribution evidence, enabled management shall remain settled without creating empty sources, aliases, or alias-only ignore entries. The first real source content or eligible Rule/Knowledge contribution shall reconcile required aliases in the same operation. An alias copy is byte-identical to its source. A differing file at an alias path that AXM has no record of writing blocks the operation unless replacing unrecorded files is explicitly requested.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A single instructions file can carry material owned by different people and tools. Their edits must remain distinguishable.

### Origin

Established as `cli/instructions/enable/records-choice-and-reconciles-aliases`.

- [`cli/mutations-are-closure-atomic`](<cli-mutations-are-closure-atomic.requirement.spec-report.md>)

- [`cli/invalid-ownership-markers-block-reconciliation`](<cli-invalid-ownership-markers-block-reconciliation.requirement.spec-report.md>)
- Supersedes `cli/instructions/management-is-explicit`.

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

The installed parser selects an authored file and gitignore policy, and the disk witness compares the requested source, aliases, settings and ignore region before and after preview and apply.

## Verification

- [Acceptance platform checks in records-choice-and-reconciles-aliases.test.ts](<../../packages/core/workspace-features/src/configuration/instructions/records-choice-and-reconciles-aliases.test.ts>)
- [Additional process checks in instructions-file-options.e2e.test.ts](<../../apps/cli-e2e/src/instructions-file-options.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/instructions/enable/records-choice-and-reconciles-aliases.requirement.spec.md#enabling-instruction-file-management-records-the-explicit-choice-and-reconciles-aliases-together>)
