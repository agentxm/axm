---
type: requirement-spec
id: cli_upgrade_availability-failures-are-attributed
verification:
  - name: "Memory checks in availability-failures-are-attributed.test.ts"
    source: ../../../../apps/cli/src/root/upgrade/availability-failures-are-attributed.test.ts
---

# Availability outcomes retain the observed reason

## Statement

When installer preparation or availability blocks an upgrade, human and machine results shall agree with the recorded observation, distinguish affirmative absence from indeterminate failure and formula version mismatch, and report mutation and verification as not attempted.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/availability-failures-are-attributed`.

- [`cli/upgrade/machine-result-is-upgrade-assessment`](machine-result-is-upgrade-assessment.requirement.spec.md)

## Evidence

Memory checks using example (per-change).
