---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/upgrade/requires-a-supported-upgrade-route.requirement.spec.md#unsupported-upgrade-routes-require-explicit-recovery"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unsupported upgrade routes require explicit recovery

## Statement

When an installation is owned by a manager that AXM cannot use for in-place upgrade, AXM shall leave that installation unchanged and report an explicit recovery route without silently delegating to another manager.

## Applies to

**Targets:** [CLI Maintenance](<../components/cli-maintenance/cli-maintenance.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/requires-a-supported-upgrade-route`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in requires-a-supported-upgrade-route.test.ts](<../../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/requires-a-supported-upgrade-route.test.ts>)

---

[View source](<../../specs/requirements/cli/upgrade/requires-a-supported-upgrade-route.requirement.spec.md#unsupported-upgrade-routes-require-explicit-recovery>)
