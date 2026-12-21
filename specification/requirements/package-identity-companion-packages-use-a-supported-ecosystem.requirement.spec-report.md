---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/package-identity/companion-packages-use-a-supported-ecosystem.requirement.spec.md#companion-packages-and-their-compatibility-ranges-name-a-supported-package-ecosystem"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Companion packages and their compatibility ranges name a supported package ecosystem

## Statement

A companion package identity and its compatibility range shall each name a supported concrete package ecosystem, and a declaration naming a generic version scheme or an ecosystem the product does not support shall be refused with guidance naming that ecosystem.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `package-identity/companion-packages-use-a-supported-ecosystem`.

- [`package-identity/companion-packages-are-identities-not-pins`](<package-identity-companion-packages-are-identities-not-pins.requirement.spec-report.md>)

- [`package-identity/compatibility-ranges-match-the-package-ecosystem`](<package-identity-compatibility-ranges-match-the-package-ecosystem.requirement.spec-report.md>)

## Evidence

Memory checks using example, decision-table (per-change).

## Verification

- [Memory checks in companion-packages-use-a-supported-ecosystem.test.ts](<../../packages/core/extension-model/src/unstable/package-urls/companion-packages-use-a-supported-ecosystem.test.ts>)

---

[View source](<../../specs/requirements/package-identity/companion-packages-use-a-supported-ecosystem.requirement.spec.md#companion-packages-and-their-compatibility-ranges-name-a-supported-package-ecosystem>)
