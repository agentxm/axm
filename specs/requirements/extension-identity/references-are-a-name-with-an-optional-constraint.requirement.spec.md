---
type: requirement-spec
id: extension-identity_references-are-a-name-with-an-optional-constraint
verification:
  - name: "Memory checks in references-are-a-name-with-an-optional-constraint.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/extensions/references-are-a-name-with-an-optional-constraint.test.ts
---

# An extension reference is a fully qualified name with an optional version constraint

## Statement

An extension reference shall identify exactly the extension its fully qualified name identifies regardless of any appended version constraint, and a reference whose appended constraint is not a valid version constraint shall be rejected with guidance naming the version constraint.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Extension adoption](../../axm.system.spec.md#extension-adoption)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extension-identity/references-are-a-name-with-an-optional-constraint`.

- [`extension-identity/canonical-names-round-trip`](canonical-names-round-trip.requirement.spec.md)

- [`extension-identity/malformed-names-are-rejected`](malformed-names-are-rejected.requirement.spec.md)

## Evidence

Memory checks using property, example (per-change).
