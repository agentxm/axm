---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/source-selection-is-one-question.requirement.spec.md#choosing-what-to-install-from-a-source-is-one-question"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Choosing what to install from a source is one question

## Statement

Where a prompt can open and an install request leaves open what to take from a source, AXM shall identify the source when safe to display, state how many extensions of each type it offers and the category count for a single type spanning multiple categories, and ask one question listing all choices, Packs first. AXM shall distinguish types in a mixed list and same-name skills by source path, keep focused descriptions within the space left on the row, and show the extensions a picked Pack brings as included without counting them among those picked. AXM shall require at least one selection and leave workspace state unchanged on cancellation.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/source-selection-is-one-question`.

- [`cli/install/selects-requested-source-extensions`](<cli-install-selects-requested-source-extensions.requirement.spec-report.md>)

- [`cli/interactions-retain-context-and-disposition`](<cli-interactions-retain-context-and-disposition.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

The install handler discovers native source packages and observes unchanged workspace state after cancellation; scripted questions do not establish terminal-emulator rendering.

The scripted terminal replays keys through the production prompt. These examples do not establish behavior with a remote Git source. To close this gap, exercise source selection against a remote Git fixture.

## Open questions

How should the question show an extension the workspace already desires, directly or through a Pack?

## Verification

- [Platform checks in source-selection-is-one-question.test.ts](<../../apps/cli/src/root/install/source-selection-is-one-question.test.ts>)

---

[View source](<../../specs/requirements/cli/install/source-selection-is-one-question.requirement.spec.md#choosing-what-to-install-from-a-source-is-one-question>)
