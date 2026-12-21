---
type: requirement-spec
id: package-identity_companion-packages-are-identities-not-pins
verification:
  - name: "Memory checks in companion-packages-are-identities-not-pins.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/package-urls/companion-packages-are-identities-not-pins.test.ts
---

# A companion package names an ecosystem package identity, never a pinned version

## Statement

A companion package shall be declared by a versionless package identity, and a declaration that pins a version shall be refused with guidance toward the compatibility range.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Authoring and creation](../../axm.system.spec.md#authoring-and-creation)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `package-identity/companion-packages-are-identities-not-pins`.

## Evidence

Memory checks using example, decision-table (per-change).
