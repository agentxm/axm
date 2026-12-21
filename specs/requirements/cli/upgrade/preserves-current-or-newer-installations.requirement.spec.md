---
type: requirement-spec
id: cli_upgrade_preserves-current-or-newer-installations
verification:
  - name: "Memory checks in preserves-current-or-newer-installations.test.ts"
    source: ../../../../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/preserves-current-or-newer-installations.test.ts
---

# Upgrade preserves current and newer installations unless equal-version reinstall is requested

## Statement

AXM shall leave an equal or newer installation unchanged unless equal-version reinstallation is explicitly requested, and shall refuse a downgrade even when reinstallation is requested.

## Applies to

**Targets:** [CLI Maintenance](../../../../packages/supporting/cli-maintenance/specs/cli-maintenance.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/preserves-current-or-newer-installations`.

## Evidence

Memory checks using example (per-change).
