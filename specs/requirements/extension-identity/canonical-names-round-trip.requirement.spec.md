---
type: requirement-spec
id: extension-identity_canonical-names-round-trip
verification:
  - name: "Memory checks in canonical-names-round-trip.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/extensions/canonical-names-round-trip.test.ts
---

# A canonical extension name always parses back to the identity that produced it

## Statement

A fully qualified name or owner handle produced from an extension identity shall parse back to exactly that identity.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Extension adoption](../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extension-identity/canonical-names-round-trip`.

## Evidence

Memory checks using property, example (per-change).
