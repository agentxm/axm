---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/package-identity/compatibility-ranges-are-well-formed.requirement.spec.md#a-companion-compatibility-range-is-a-well-formed-vers-range-with-at-least-one-plain-constraint"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A companion compatibility range is a well-formed vers range with at least one plain constraint

## Statement

A companion compatibility range shall be a vers range with the vers prefix, an ecosystem scheme, and at least one plain constraint, and a range that omits the prefix, carries no constraint, is wildcard-only, or percent-encodes its constraints shall be refused with guidance naming the flaw.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `package-identity/compatibility-ranges-are-well-formed`.

- [`package-identity/compatibility-ranges-match-the-package-ecosystem`](<package-identity-compatibility-ranges-match-the-package-ecosystem.requirement.spec-report.md>)

## Evidence

Memory checks using example, decision-table (per-change).

## Verification

- [Memory checks in compatibility-ranges-are-well-formed.test.ts](<../../packages/core/extension-model/src/unstable/package-urls/compatibility-ranges-are-well-formed.test.ts>)

---

[View source](<../../specs/requirements/package-identity/compatibility-ranges-are-well-formed.requirement.spec.md#a-companion-compatibility-range-is-a-well-formed-vers-range-with-at-least-one-plain-constraint>)
