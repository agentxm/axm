---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/package-identity/compatibility-ranges-match-the-package-ecosystem.requirement.spec.md#a-companion-compatibility-range-names-the-same-ecosystem-as-its-package-identity"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A companion compatibility range names the same ecosystem as its package identity

## Statement

A companion declaration that carries a compatibility range shall be accepted only when the range names the same package ecosystem as the package identity, and a mismatched pair shall be refused with guidance naming both ecosystems.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `package-identity/compatibility-ranges-match-the-package-ecosystem`.

## Evidence

Memory checks using example, decision-table (per-change).

## Verification

- [Memory checks in compatibility-ranges-match-the-package-ecosystem.test.ts](<../../packages/core/extension-model/src/unstable/package-urls/compatibility-ranges-match-the-package-ecosystem.test.ts>)

---

[View source](<../../specs/requirements/package-identity/compatibility-ranges-match-the-package-ecosystem.requirement.spec.md#a-companion-compatibility-range-names-the-same-ecosystem-as-its-package-identity>)
