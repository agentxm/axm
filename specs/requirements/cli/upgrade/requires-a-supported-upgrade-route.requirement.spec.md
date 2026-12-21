---
type: requirement-spec
id: cli_upgrade_requires-a-supported-upgrade-route
verification:
  - name: "Memory checks in requires-a-supported-upgrade-route.test.ts"
    source: ../../../../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/requires-a-supported-upgrade-route.test.ts
---

# Unsupported upgrade routes require explicit recovery

## Statement

When an installation is owned by a manager that AXM cannot use for in-place upgrade, AXM shall leave that installation unchanged and report an explicit recovery route without silently delegating to another manager.

## Applies to

**Targets:** [CLI Maintenance](../../../../packages/supporting/cli-maintenance/specs/cli-maintenance.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/requires-a-supported-upgrade-route`.

## Evidence

Memory checks using example (per-change).
