---
type: requirement-spec
id: package-identity_compatibility-ranges-are-well-formed
verification:
  - name: "Memory checks in compatibility-ranges-are-well-formed.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/package-urls/compatibility-ranges-are-well-formed.test.ts
---

# A companion compatibility range is a well-formed vers range with at least one plain constraint

## Statement

A companion compatibility range shall be a vers range with the vers prefix, an ecosystem scheme, and at least one plain constraint, and a range that omits the prefix, carries no constraint, is wildcard-only, or percent-encodes its constraints shall be refused with guidance naming the flaw.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Authoring and creation](../../axm.system.spec.md#authoring-and-creation)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `package-identity/compatibility-ranges-are-well-formed`.

- [`package-identity/compatibility-ranges-match-the-package-ecosystem`](compatibility-ranges-match-the-package-ecosystem.requirement.spec.md)

## Evidence

Memory checks using example, decision-table (per-change).
