---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/availability-failures-are-attributed.requirement.spec.md#availability-outcomes-retain-the-observed-reason"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Availability outcomes retain the observed reason

## Statement

When installer preparation or availability blocks an upgrade, human and machine results shall agree with the recorded observation, distinguish affirmative absence from indeterminate failure and formula version mismatch, and report mutation and verification as not attempted.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/availability-failures-are-attributed`.

- [`cli/upgrade/machine-result-is-upgrade-assessment`](<cli-upgrade-machine-result-is-upgrade-assessment.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in availability-failures-are-attributed.test.ts](<../../apps/cli/src/root/upgrade/availability-failures-are-attributed.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/availability-failures-are-attributed.requirement.spec.md#availability-outcomes-retain-the-observed-reason>)
