---
type: requirement-spec
id: cli_setup_unattended-apply-requires-explicit-intent
verification:
  - name: "Acceptance platform checks in unattended-apply-requires-explicit-intent.test.ts"
    source: ../../../../packages/core/workspace-features/src/configuration/setup/unattended-apply-requires-explicit-intent.test.ts
  - name: "Additional process checks in init.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/init.e2e.test.ts
---

# Unattended initialization applies only what the request said explicitly

## Statement

When axm init would apply unattended to a workspace that has no settings, AXM shall apply only when preapproval, an explicit scope, and at least one explicit agent are all present, and shall otherwise report that approval is required without writing anything. Preapproval never implies replacing a differing instruction alias AXM has no record of writing.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/unattended-apply-requires-explicit-intent`.

- [`cli/machine-mode-never-prompts`](../machine-mode-never-prompts.requirement.spec.md)

## Evidence

This Vitest entrypoint executes the imported cli-commands/init/command.e2e.ts scenarios through real CLI processes. They observe bundled files, unattended initialization prerequisites, and repeated initialization preserving declared configuration. Imported source bytes remain part of the repository execution inputs; this binding attributes evidence to the selected entrypoint, not to an import alone.

Platform checks using decision-table (per-change).

Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.
