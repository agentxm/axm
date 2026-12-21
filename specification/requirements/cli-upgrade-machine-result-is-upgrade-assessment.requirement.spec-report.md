---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/machine-result-is-upgrade-assessment.requirement.spec.md#machine-upgrade-emits-one-complete-assessment"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Machine upgrade emits one complete assessment

## Statement

When upgrade reports an assessment in machine mode, AXM shall emit exactly one upgrade-assessment-v1 result that separately records intent, platform, ownership, canonical selection, installer availability, target, mutation, verification, recovery, command evidence, and disposition, with its operation mode and outcome in the common envelope and ok agreeing with process exit. The command offered to apply a preview shall pin the resolved target version and retain the reinstall choice.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/machine-result-is-upgrade-assessment`.

## Evidence

Memory checks using contract, example (per-change).

## Verification

- [Memory checks in machine-result-is-upgrade-assessment.test.ts](<../../apps/cli/src/root/upgrade/machine-result-is-upgrade-assessment.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/machine-result-is-upgrade-assessment.requirement.spec.md#machine-upgrade-emits-one-complete-assessment>)
