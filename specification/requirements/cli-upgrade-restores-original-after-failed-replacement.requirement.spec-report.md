---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/restores-original-after-failed-replacement.requirement.spec.md#script-upgrade-restores-the-original-after-replacement-fails-verification"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Script upgrade restores the original after replacement fails verification

## Statement

When a script-owned executable has been replaced but cannot be verified as the selected version, or the operation is interrupted before completion, AXM shall restore the original executable and shall not report a successful upgrade.

## Applies to

**Targets:** [CLI Maintenance](<../components/cli-maintenance/cli-maintenance.component.spec-report.md>)

Filesystem restoration remains available; operating-system or storage failures that also prevent rollback require separate recovery evidence.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/restores-original-after-failed-replacement`.

## Evidence

Platform checks using example (per-change).

Production script installation stages, replaces and restores actual files in a native temporary installation; the controlled subprocess port reports versions and does not establish binary viability.

Restoration after an externally terminated replacement is witnessed in process, through the finalizer the interrupt runs, rather than at the process boundary: latest-release discovery and asset URLs are compiled constants with no environment override, so no installed-boundary run can serve a release fixture to the built executable. To close this gap, the self-update capability accepts a release-origin override that a controlled run may point at a local fixture, and an installed-boundary example signals the running upgrade and observes the restored executable and exit status.

## Verification

- [Platform checks in restores-original-after-failed-replacement.test.ts](<../../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/restores-original-after-failed-replacement.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/restores-original-after-failed-replacement.requirement.spec.md#script-upgrade-restores-the-original-after-replacement-fails-verification>)
