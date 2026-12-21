---
type: requirement-spec
id: cli_install_first-install-sets-up-the-workspace
verification:
  - name: "Platform checks in first-install-sets-up-the-workspace.test.ts"
    source: ../../../../apps/cli/src/root/install/first-install-sets-up-the-workspace.test.ts
---

# A first install a person can answer sets the workspace up

## Statement

Where a prompt can open, an install applied into an uninitialized scope shall, after the person has selected what to install, offer compatible agents for a skill install when none were named, ask in one project instruction choice whether and from which file to manage instructions, summarize the selected extensions, source, configured agents and planned destinations separately from the workspace changes, and show the bundled AXM skill in the setup plan. Before approval AXM shall group the unsupported agent outputs identified by the plan for each extension type, naming the affected agents and, when only some extensions of a type are unsupported, the affected extensions. On approval AXM shall install the bundled skill within the setup transaction before installing the selected extensions. A cancelled or empty selection shall ask nothing further, and a cancelled question or declined plan shall write no state. For new skills AXM shall report the resulting delivery and a relevant inspection command.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/first-install-sets-up-the-workspace`.

- [`cli/install/first-install-establishes-minimal-state`](first-install-establishes-minimal-state.requirement.spec.md)

- [`cli/setup/first-use-plan-and-migration`](../setup/first-use-plan-and-migration.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

The production first-use and install handlers run over native temporary directories; settings, instruction links and installed content establish the accepted setup outcome. Scripted questions do not establish terminal-emulator rendering.

## Open questions

A Skills-manager handoff into an uninitialized scope sets the workspace up the same way, but no example here exercises that route.
