---
type: requirement-spec
id: cli_setup_initializes-selected-workspace
verification:
  - name: "Acceptance platform checks in initializes-selected-workspace.test.ts"
    source: ../../../../apps/cli/src/root/init/initializes-selected-workspace.test.ts
  - name: "Additional process checks in init.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/init.e2e.test.ts
---

# axm init initializes the selected workspace

## Statement

When axm init is approved for an uninitialized directory, AXM shall create the selected workspace settings, lockfile, and bundled AXM skill for the chosen agents while preserving other scopes and requiring an explicit affirmative answer to proceed interactively without agents.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/initializes-selected-workspace`.

- [`cli/setup/unattended-apply-requires-explicit-intent`](unattended-apply-requires-explicit-intent.requirement.spec.md)

## Evidence

This Vitest entrypoint executes the imported cli-commands/init/command.e2e.ts scenarios through real CLI processes. They observe bundled files, unattended initialization prerequisites, and repeated initialization preserving declared configuration. Imported source bytes remain part of the repository execution inputs; this binding attributes evidence to the selected entrypoint, not to an import alone.

Platform checks using example (per-change).

Creating the settings document and lockfile belongs to the configuration feature while the bundled official skill travels with the executable, so the application layer that composes both is the lowest layer at which one initialization produces all three; the artifacts it writes are files in a real directory.
