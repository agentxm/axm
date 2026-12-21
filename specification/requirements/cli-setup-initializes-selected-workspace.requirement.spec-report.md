---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/setup/initializes-selected-workspace.requirement.spec.md#axm-init-initializes-the-selected-workspace"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# axm init initializes the selected workspace

## Statement

When axm init is approved for an uninitialized directory, AXM shall create the selected workspace settings, lockfile, and bundled AXM skill for the chosen agents while preserving other scopes and requiring an explicit affirmative answer to proceed interactively without agents.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/initializes-selected-workspace`.

- [`cli/setup/unattended-apply-requires-explicit-intent`](<cli-setup-unattended-apply-requires-explicit-intent.requirement.spec-report.md>)

## Evidence

This Vitest entrypoint executes the imported cli-commands/init/command.e2e.ts scenarios through real CLI processes. They observe bundled files, unattended initialization prerequisites, and repeated initialization preserving declared configuration. Imported source bytes remain part of the repository execution inputs; this binding attributes evidence to the selected entrypoint, not to an import alone.

Platform checks using example (per-change).

Creating the settings document and lockfile belongs to the configuration feature while the bundled official skill travels with the executable, so the application layer that composes both is the lowest layer at which one initialization produces all three; the artifacts it writes are files in a real directory.

## Verification

- [Acceptance platform checks in initializes-selected-workspace.test.ts](<../../apps/cli/src/root/init/initializes-selected-workspace.test.ts>)
- [Additional process checks in init.e2e.test.ts](<../../apps/cli-e2e/src/init.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/setup/initializes-selected-workspace.requirement.spec.md#axm-init-initializes-the-selected-workspace>)
