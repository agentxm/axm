---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/discloses-resolved-ownership-before-mutation.requirement.spec.md#upgrade-discloses-the-installer-it-resolved-and-the-version-it-selected-before-mutating"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Upgrade discloses the installer it resolved and the version it selected before mutating

## Statement

Upgrade shall disclose the install method it detected and the version it selected before it performs the first mutation, and shall disclose both without performing any mutation when asked for a preview.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/discloses-resolved-ownership-before-mutation`.

- [`cli/upgrade/ownership-precedes-release-selection`](<cli-upgrade-ownership-precedes-release-selection.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in discloses-resolved-ownership-before-mutation.test.ts](<../../apps/cli/src/root/upgrade/discloses-resolved-ownership-before-mutation.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/discloses-resolved-ownership-before-mutation.requirement.spec.md#upgrade-discloses-the-installer-it-resolved-and-the-version-it-selected-before-mutating>)
