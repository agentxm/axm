---
type: requirement-spec
id: extension-identity_malformed-names-are-rejected
verification:
  - name: "Memory checks in malformed-names-are-rejected.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/extensions/malformed-names-are-rejected.test.ts
---

# A malformed extension name is rejected with a typed failure naming the input

## Statement

A reference that does not match the extension name grammar, including any bare name, shall be rejected with a typed failure that preserves the offending input.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `extension-identity/malformed-names-are-rejected`.

## Evidence

Memory checks using decision-table, property, example (per-change).
