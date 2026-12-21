---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/preview-is-pure.requirement.spec.md#upgrade-preview-resolves-the-installation-change-without-performing-it"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Upgrade preview resolves the installation change without performing it

## Statement

When upgrade runs in preview mode against an installation with a newer promoted release, it shall report the installer, the target, and the command it would run with a previewed outcome and shall invoke no installer command, persist no install metadata, and write no update-check cache.

## Applies to

**Targets:** [CLI Maintenance](<../components/cli-maintenance/cli-maintenance.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/upgrade/preview-is-pure`.

- [`cli/upgrade/discloses-resolved-ownership-before-mutation`](<cli-upgrade-discloses-resolved-ownership-before-mutation.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in preview-is-pure.test.ts](<../../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/preview-is-pure.requirement.spec.md#upgrade-preview-resolves-the-installation-change-without-performing-it>)
