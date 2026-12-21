---
type: requirement-spec
id: settings-contract_accepted-settings-round-trip-losslessly
verification:
  - name: "Memory checks in accepted-settings-round-trip-losslessly.test.ts"
    source: ../../../packages/core/workspace-kernel/src/workspace-state/desired/settings/accepted-settings-round-trip-losslessly.test.ts
---

# An accepted settings document re-encodes exactly as it was authored

## Statement

A settings document the product accepts shall re-encode to exactly the authored document, including entries in object form and content the product does not recognize.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `settings-contract/accepted-settings-round-trip-losslessly`.

- [`settings-contract/saving-settings-preserves-authored-formatting`](saving-settings-preserves-authored-formatting.requirement.spec.md)

## Evidence

Memory checks using example (per-change).
