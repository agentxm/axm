---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/exact-version-bypasses-discovery.requirement.spec.md#exact-upgrade-bypasses-release-discovery"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Exact upgrade bypasses release discovery

## Statement

An upgrade naming a normalized stable semantic version shall derive its immutable production distribution coordinate without discovery, and shall reject leading-v, prerelease, or non-normalized versions before mutation.

## Applies to

**Targets:** [CLI Maintenance](<../components/cli-maintenance/cli-maintenance.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/exact-version-bypasses-discovery`.

## Evidence

Memory checks using decision-table (per-change).

## Verification

- [Memory checks in exact-version-bypasses-discovery.test.ts](<../../packages/supporting/cli-maintenance/src/self-update/adapters/releases/exact-version-bypasses-discovery.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/exact-version-bypasses-discovery.requirement.spec.md#exact-upgrade-bypasses-release-discovery>)
