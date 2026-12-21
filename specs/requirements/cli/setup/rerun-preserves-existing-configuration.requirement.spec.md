---
type: requirement-spec
id: cli_setup_rerun-preserves-existing-configuration
verification:
  - name: "Acceptance platform checks in rerun-preserves-existing-configuration.test.ts"
    source: ../../../../packages/core/workspace-features/src/configuration/setup/rerun-preserves-existing-configuration.test.ts
  - name: "Additional process checks in init.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/init.e2e.test.ts
---

# Repeated initialization preserves the existing workspace

## Statement

When axm init runs against an initialized workspace, AXM shall preserve its settings, lockfile, authored content, and agent outputs even if different agents are supplied, directing membership changes to the agent commands, except that it shall settle an instruction-management choice the project workspace has never recorded: asking where a prompt can open, applying an explicit instruction choice or the documented default under preapproval, and otherwise leaving the choice open. Settling that choice shall block, with a recovery, on a differing alias AXM has no record of writing rather than silently preserving it, and shall refuse a lockfile version this CLI does not read before writing anything.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/rerun-preserves-existing-configuration`.

- [`cli/setup/initializes-selected-workspace`](initializes-selected-workspace.requirement.spec.md)

## Evidence

This Vitest entrypoint executes the imported cli-commands/init/command.e2e.ts scenarios through real CLI processes. They observe bundled files, unattended initialization prerequisites, and repeated initialization preserving declared configuration. Imported source bytes remain part of the repository execution inputs; this binding attributes evidence to the selected entrypoint, not to an import alone.

Platform checks using example (per-change).

Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.
