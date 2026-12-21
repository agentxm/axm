---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/setup/rerun-preserves-existing-configuration.requirement.spec.md#repeated-initialization-preserves-the-existing-workspace"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Repeated initialization preserves the existing workspace

## Statement

When axm init runs against an initialized workspace, AXM shall preserve its settings, lockfile, authored content, and agent outputs even if different agents are supplied, directing membership changes to the agent commands, except that it shall settle an instruction-management choice the project workspace has never recorded: asking where a prompt can open, applying an explicit instruction choice or the documented default under preapproval, and otherwise leaving the choice open. Settling that choice shall block, with a recovery, on a differing alias AXM has no record of writing rather than silently preserving it, and shall refuse a lockfile version this CLI does not read before writing anything.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/rerun-preserves-existing-configuration`.

- [`cli/setup/initializes-selected-workspace`](<cli-setup-initializes-selected-workspace.requirement.spec-report.md>)

## Evidence

This Vitest entrypoint executes the imported cli-commands/init/command.e2e.ts scenarios through real CLI processes. They observe bundled files, unattended initialization prerequisites, and repeated initialization preserving declared configuration. Imported source bytes remain part of the repository execution inputs; this binding attributes evidence to the selected entrypoint, not to an import alone.

Platform checks using example (per-change).

Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.

## Verification

- [Acceptance platform checks in rerun-preserves-existing-configuration.test.ts](<../../packages/core/workspace-features/src/configuration/setup/rerun-preserves-existing-configuration.test.ts>)
- [Additional process checks in init.e2e.test.ts](<../../apps/cli-e2e/src/init.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/setup/rerun-preserves-existing-configuration.requirement.spec.md#repeated-initialization-preserves-the-existing-workspace>)
