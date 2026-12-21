---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/package-identity/companion-packages-are-identities-not-pins.requirement.spec.md#a-companion-package-names-an-ecosystem-package-identity-never-a-pinned-version"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A companion package names an ecosystem package identity, never a pinned version

## Statement

A companion package shall be declared by a versionless package identity, and a declaration that pins a version shall be refused with guidance toward the compatibility range.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `package-identity/companion-packages-are-identities-not-pins`.

## Evidence

Memory checks using example, decision-table (per-change).

## Verification

- [Memory checks in companion-packages-are-identities-not-pins.test.ts](<../../packages/core/extension-model/src/unstable/package-urls/companion-packages-are-identities-not-pins.test.ts>)

---

[View source](<../../specs/requirements/package-identity/companion-packages-are-identities-not-pins.requirement.spec.md#a-companion-package-names-an-ecosystem-package-identity-never-a-pinned-version>)
