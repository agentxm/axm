---
type: requirement-spec
id: package-identity_compatibility-ranges-match-the-package-ecosystem
verification:
  - name: "Memory checks in compatibility-ranges-match-the-package-ecosystem.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/package-urls/compatibility-ranges-match-the-package-ecosystem.test.ts
---

# A companion compatibility range names the same ecosystem as its package identity

## Statement

A companion declaration that carries a compatibility range shall be accepted only when the range names the same package ecosystem as the package identity, and a mismatched pair shall be refused with guidance naming both ecosystems.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Authoring and creation](../../axm.system.spec.md#authoring-and-creation)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `package-identity/compatibility-ranges-match-the-package-ecosystem`.

## Evidence

Memory checks using example, decision-table (per-change).
