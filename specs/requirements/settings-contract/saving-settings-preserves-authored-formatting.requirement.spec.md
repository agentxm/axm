---
type: requirement-spec
id: settings-contract_saving-settings-preserves-authored-formatting
verification:
  - name: "Platform checks in saving-settings-preserves-authored-formatting.test.ts"
    source: ../../../packages/core/workspace-kernel/src/workspace-state/desired/settings/saving-settings-preserves-authored-formatting.test.ts
---

# Saving settings preserves authored formatting, ordering, and unrecognized content

## Statement

When the product saves settings back to axm.json, it shall preserve the authored indentation, key order, and unrecognized content, and rewriting unchanged settings shall leave the file byte-identical.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `settings-contract/saving-settings-preserves-authored-formatting`.

## Evidence

Platform checks using golden-output, example (per-change).

Production settings persistence reads and rewrites a native settings document; exact authored bytes establish formatting and unrelated-content preservation.
