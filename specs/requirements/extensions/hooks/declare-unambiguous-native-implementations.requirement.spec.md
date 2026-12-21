---
type: requirement-spec
id: extensions_hooks_declare-unambiguous-native-implementations
verification:
  - name: "Memory checks in native-implementations.test.ts"
    source: ../../../../packages/core/extension-model/src/unstable/hooks/native-implementations.test.ts
---

# Hook extensions declare explicit native implementations with complete file references

## Statement

A Hook extension shall identify native implementations and bindings uniquely, preserve exact native events and shared behavior, coverage and failure requirements, reference only declared configuration and safe package files, and select an implementation only when target constraints identify it unambiguously while reporting unknown host facts as conditions.

## Applies to

**Targets:** [Extension Model](../../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `extensions/hooks/declare-unambiguous-native-implementations`.

## Evidence

Memory checks using example, decision-table (per-change).

[Binding semantics and resolution criteria](../../../../docs/architecture/extensions/hooks.md#behavioral-contracts-and-protocol-versions) govern selection. See the [native event requirement](../../agents/catalog/qualifies-native-hook-events.requirement.spec.md) for the scope of a capability claim.
