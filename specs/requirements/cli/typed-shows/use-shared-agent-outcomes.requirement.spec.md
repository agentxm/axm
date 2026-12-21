---
type: requirement-spec
id: cli_typed-shows_use-shared-agent-outcomes
verification:
  - name: "Platform checks in typed-shows-use-shared-agent-outcomes.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/typed-shows-use-shared-agent-outcomes.test.ts
---

# Typed inspection reports the shared agent output status contract

## Statement

Every typed show result shall report each subject's agent output statuses in a common collection, supplying extension type and name once through the enclosing subject identity while retaining agent identity, lifecycle outcome, bounded reason code, and optional inspection detail. Native evidence and reader declarations shall resolve through the document's result-local tables. Per-agent rows shall omit repeated extension identity and the superseded agent and status representation.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/typed-shows/use-shared-agent-outcomes`.

## Evidence

Platform checks using decision-table, contract (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
