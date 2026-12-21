---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/installer-availability-gates-mutation.requirement.spec.md#installer-availability-gates-upgrade-mutation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Installer availability gates upgrade mutation

## Statement

Before mutating an npm-, pnpm-, Yarn-, or Homebrew-owned installation, upgrade shall establish that the selected exact version is available through that installer; lagging, leading, unavailable, or indeterminate publication state shall leave the installation unchanged and report recovery guidance.

## Applies to

**Targets:** [CLI Maintenance](<../components/cli-maintenance/cli-maintenance.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/installer-availability-gates-mutation`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in installer-availability-gates-mutation.test.ts](<../../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/installer-availability-gates-mutation.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/installer-availability-gates-mutation.requirement.spec.md#installer-availability-gates-upgrade-mutation>)
