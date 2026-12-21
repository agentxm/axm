---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/first-install-sets-up-the-workspace.requirement.spec.md#a-first-install-a-person-can-answer-sets-the-workspace-up"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A first install a person can answer sets the workspace up

## Statement

Where a prompt can open, an install applied into an uninitialized scope shall, after the person has selected what to install, offer compatible agents for a skill install when none were named, ask in one project instruction choice whether and from which file to manage instructions, summarize the selected extensions, source, configured agents and planned destinations separately from the workspace changes, and show the bundled AXM skill in the setup plan. Before approval AXM shall group the unsupported agent outputs identified by the plan for each extension type, naming the affected agents and, when only some extensions of a type are unsupported, the affected extensions. On approval AXM shall install the bundled skill within the setup transaction before installing the selected extensions. A cancelled or empty selection shall ask nothing further, and a cancelled question or declined plan shall write no state. For new skills AXM shall report the resulting delivery and a relevant inspection command.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/first-install-sets-up-the-workspace`.

- [`cli/install/first-install-establishes-minimal-state`](<cli-install-first-install-establishes-minimal-state.requirement.spec-report.md>)

- [`cli/setup/first-use-plan-and-migration`](<cli-setup-first-use-plan-and-migration.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

The production first-use and install handlers run over native temporary directories; settings, instruction links and installed content establish the accepted setup outcome. Scripted questions do not establish terminal-emulator rendering.

## Open questions

A Skills-manager handoff into an uninitialized scope sets the workspace up the same way, but no example here exercises that route.

## Verification

- [Platform checks in first-install-sets-up-the-workspace.test.ts](<../../apps/cli/src/root/install/first-install-sets-up-the-workspace.test.ts>)

---

[View source](<../../specs/requirements/cli/install/first-install-sets-up-the-workspace.requirement.spec.md#a-first-install-a-person-can-answer-sets-the-workspace-up>)
