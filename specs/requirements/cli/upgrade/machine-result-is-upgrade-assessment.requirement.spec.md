---
type: requirement-spec
id: cli_upgrade_machine-result-is-upgrade-assessment
verification:
  - name: "Memory checks in machine-result-is-upgrade-assessment.test.ts"
    source: ../../../../apps/cli/src/root/upgrade/machine-result-is-upgrade-assessment.test.ts
---

# Machine upgrade emits one complete assessment

## Statement

When upgrade reports an assessment in machine mode, AXM shall emit exactly one upgrade-assessment-v1 result that separately records intent, platform, ownership, canonical selection, installer availability, target, mutation, verification, recovery, command evidence, and disposition, with its operation mode and outcome in the common envelope and ok agreeing with process exit. The command offered to apply a preview shall pin the resolved target version and retain the reinstall choice.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/machine-result-is-upgrade-assessment`.

## Evidence

Memory checks using contract, example (per-change).
