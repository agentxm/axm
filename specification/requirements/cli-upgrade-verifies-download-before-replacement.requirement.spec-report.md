---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/verifies-download-before-replacement.requirement.spec.md#script-upgrade-verifies-a-download-before-replacing-the-installed-executable"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Script upgrade verifies a download before replacing the installed executable

## Statement

For a script-owned installation, AXM shall preserve the installed executable unless the selected download has exactly one valid matching checksum and reports the selected version.

## Applies to

**Targets:** [CLI Maintenance](<../components/cli-maintenance/cli-maintenance.component.spec-report.md>)

The controlled process port reports executable versions; native binary viability is established by installed-boundary evidence.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/verifies-download-before-replacement`.

## Evidence

Platform checks using example (per-change).

Production script installation stages, replaces and restores actual files in a native temporary installation; the controlled subprocess port reports versions and does not establish binary viability.

## Verification

- [Platform checks in verifies-download-before-replacement.test.ts](<../../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/verifies-download-before-replacement.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/verifies-download-before-replacement.requirement.spec.md#script-upgrade-verifies-a-download-before-replacing-the-installed-executable>)
