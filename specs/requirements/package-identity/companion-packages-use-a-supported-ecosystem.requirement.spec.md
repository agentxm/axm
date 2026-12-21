---
type: requirement-spec
id: package-identity_companion-packages-use-a-supported-ecosystem
verification:
  - name: "Memory checks in companion-packages-use-a-supported-ecosystem.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/package-urls/companion-packages-use-a-supported-ecosystem.test.ts
---

# Companion packages and their compatibility ranges name a supported package ecosystem

## Statement

A companion package identity and its compatibility range shall each name a supported concrete package ecosystem, and a declaration naming a generic version scheme or an ecosystem the product does not support shall be refused with guidance naming that ecosystem.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Authoring and creation](../../axm.system.spec.md#authoring-and-creation)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `package-identity/companion-packages-use-a-supported-ecosystem`.

- [`package-identity/companion-packages-are-identities-not-pins`](companion-packages-are-identities-not-pins.requirement.spec.md)

- [`package-identity/compatibility-ranges-match-the-package-ecosystem`](compatibility-ranges-match-the-package-ecosystem.requirement.spec.md)

## Evidence

Memory checks using example, decision-table (per-change).
