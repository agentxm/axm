---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/first-install-establishes-minimal-state.requirement.spec.md#an-unattended-first-install-establishes-only-selected-management-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An unattended first install establishes only selected management state

## Statement

An explicit source install into an uninitialized scope where no prompt can open, or under preview, shall establish the explicit or project-detected agent configuration and selected extension in the same operation, without Registry authentication, bundled extras, instruction synchronization, or a recorded instruction-management choice. With no explicit or detected agents it shall refuse without writing state and permit retry with --agent where no prompt can open; a preview where one can shall ask which agents to configure after the person has selected what to install, shall not ask when that selection is cancelled or finds nothing to install, and shall write no state when the question is cancelled. Its report shall name native destinations accurately and, when a project install brings active Rules or Knowledge directly or through a Pack while the instruction-management choice is unrecorded, shall name the command that settles it. Preview, malformed existing settings or resolution locks, and an unowned native collision shall preserve existing content without accepting partial workspace state.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/first-install-establishes-minimal-state`.

## Evidence

Process checks using example, decision-table (per-change).

A shipped CLI process owns first-use argument handling and workspace initialization; each case runs against isolated application and platform homes with no credentials.

The agent question, its place after the selection, and its cancellation are exercised in process against a scripted screen at apps/cli/src/root/install/first-install-order.test.ts and apps/cli/src/root/shared/first-use.test.ts; the process examples here cover only the refusal where no prompt can open. To close this gap, add a first-install example that answers and cancels the agent question through a supported terminal process harness.

## Open questions

Whether an unattended first install should instead take setup's unattended default and manage instruction files is undecided; it records no choice, so agents do not see Rules or Knowledge until setup settles it.

## Verification

- [Process checks in first-install-establishes-minimal-state.e2e.test.ts](<../../apps/cli-e2e/src/first-install-establishes-minimal-state.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/install/first-install-establishes-minimal-state.requirement.spec.md#an-unattended-first-install-establishes-only-selected-management-state>)
