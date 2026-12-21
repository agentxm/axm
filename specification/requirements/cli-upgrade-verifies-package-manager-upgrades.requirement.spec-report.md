---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/verifies-package-manager-upgrades.requirement.spec.md#package-manager-upgrade-success-requires-observed-installation-evidence"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Package-manager upgrade success requires observed installation evidence

## Statement

When an owning package manager performs an upgrade, AXM shall delegate the selected version to that owner and report success only after the owning installation and the executable selected by command lookup report that version, distinguishing failed commands, unchanged versions and unavailable verification.

## Applies to

**Targets:** [CLI Maintenance](<../components/cli-maintenance/cli-maintenance.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/verifies-package-manager-upgrades`.

## Evidence

Memory checks using example (per-change).

## Open questions

The automatic Homebrew reinstall used after a successful but unchanged upgrade remains subordinate recovery logic; its exact retry policy is not an independently accepted experience obligation.

## Verification

- [Memory checks in verifies-package-manager-upgrades.test.ts](<../../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/verifies-package-manager-upgrades.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/verifies-package-manager-upgrades.requirement.spec.md#package-manager-upgrade-success-requires-observed-installation-evidence>)
