---
type: requirement-spec
id: cli_upgrade_exact-version-bypasses-discovery
verification:
  - name: "Memory checks in exact-version-bypasses-discovery.test.ts"
    source: ../../../../packages/supporting/cli-maintenance/src/self-update/adapters/releases/exact-version-bypasses-discovery.test.ts
---

# Exact upgrade bypasses release discovery

## Statement

An upgrade naming a normalized stable semantic version shall derive its immutable production distribution coordinate without discovery, and shall reject leading-v, prerelease, or non-normalized versions before mutation.

## Applies to

**Targets:** [CLI Maintenance](../../../../packages/supporting/cli-maintenance/specs/cli-maintenance.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/exact-version-bypasses-discovery`.

## Evidence

Memory checks using decision-table (per-change).
