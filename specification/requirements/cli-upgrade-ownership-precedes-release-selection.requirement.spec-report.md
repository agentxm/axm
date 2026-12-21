---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/ownership-precedes-release-selection.requirement.spec.md#upgrade-establishes-ownership-before-release-selection"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Upgrade establishes ownership before release selection

## Statement

Upgrade shall identify the installation owner before performing canonical release selection so unresolved ownership fails without an unnecessary release-authority request and every later availability and mutation decision is installer-specific, leaving project pins and temporary installs untouched.

## Applies to

**Targets:** [CLI Maintenance](<../components/cli-maintenance/cli-maintenance.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/ownership-precedes-release-selection`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in ownership-precedes-release-selection.test.ts](<../../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/ownership-precedes-release-selection.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/ownership-precedes-release-selection.requirement.spec.md#upgrade-establishes-ownership-before-release-selection>)
