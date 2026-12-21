---
type: requirement-spec
id: cli_install_source-selection-is-one-question
verification:
  - name: "Platform checks in source-selection-is-one-question.test.ts"
    source: ../../../../apps/cli/src/root/install/source-selection-is-one-question.test.ts
---

# Choosing what to install from a source is one question

## Statement

Where a prompt can open and an install request leaves open what to take from a source, AXM shall identify the source when safe to display, state how many extensions of each type it offers and the category count for a single type spanning multiple categories, and ask one question listing all choices, Packs first. AXM shall distinguish types in a mixed list and same-name skills by source path, keep focused descriptions within the space left on the row, and show the extensions a picked Pack brings as included without counting them among those picked. AXM shall require at least one selection and leave workspace state unchanged on cancellation.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/source-selection-is-one-question`.

- [`cli/install/selects-requested-source-extensions`](selects-requested-source-extensions.requirement.spec.md)

- [`cli/interactions-retain-context-and-disposition`](../interactions-retain-context-and-disposition.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

The install handler discovers native source packages and observes unchanged workspace state after cancellation; scripted questions do not establish terminal-emulator rendering.

The scripted terminal replays keys through the production prompt. These examples do not establish behavior with a remote Git source. To close this gap, exercise source selection against a remote Git fixture.

## Open questions

How should the question show an extension the workspace already desires, directly or through a Pack?
