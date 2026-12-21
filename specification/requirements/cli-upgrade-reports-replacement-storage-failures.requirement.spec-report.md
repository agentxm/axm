---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/reports-replacement-storage-failures.requirement.spec.md#script-upgrades-distinguish-storage-failures-from-an-occupied-installation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Script upgrades distinguish storage failures from an occupied installation

## Statement

When a script upgrade cannot inspect or acquire its installation lock, prepare its replacement, or protect, replace, or restore its executable, AXM shall report the failed operation without claiming another upgrade owns the installation, preserve the original executable when restoration succeeds, and identify a retained recovery backup when restoration fails.

## Applies to

**Targets:** [CLI Maintenance](<../components/cli-maintenance/cli-maintenance.component.spec-report.md>)

The filesystem reports completed operations truthfully.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/reports-replacement-storage-failures`.

## Evidence

Platform checks using example (per-change).

Production script installation stages, replaces and restores actual files in a native temporary installation; the controlled subprocess port reports versions and does not establish binary viability.

## Verification

- [Platform checks in reports-replacement-storage-failures.test.ts](<../../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/reports-replacement-storage-failures.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/reports-replacement-storage-failures.requirement.spec.md#script-upgrades-distinguish-storage-failures-from-an-occupied-installation>)
