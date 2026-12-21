---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/preserves-current-or-newer-installations.requirement.spec.md#upgrade-preserves-current-and-newer-installations-unless-equal-version-reinstall-is-requested"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Upgrade preserves current and newer installations unless equal-version reinstall is requested

## Statement

AXM shall leave an equal or newer installation unchanged unless equal-version reinstallation is explicitly requested, and shall refuse a downgrade even when reinstallation is requested.

## Applies to

**Targets:** [CLI Maintenance](<../components/cli-maintenance/cli-maintenance.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/preserves-current-or-newer-installations`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in preserves-current-or-newer-installations.test.ts](<../../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/preserves-current-or-newer-installations.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/preserves-current-or-newer-installations.requirement.spec.md#upgrade-preserves-current-and-newer-installations-unless-equal-version-reinstall-is-requested>)
