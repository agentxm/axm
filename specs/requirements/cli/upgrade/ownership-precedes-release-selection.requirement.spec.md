---
type: requirement-spec
id: cli_upgrade_ownership-precedes-release-selection
verification:
  - name: "Memory checks in ownership-precedes-release-selection.test.ts"
    source: ../../../../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/ownership-precedes-release-selection.test.ts
---

# Upgrade establishes ownership before release selection

## Statement

Upgrade shall identify the installation owner before performing canonical release selection so unresolved ownership fails without an unnecessary release-authority request and every later availability and mutation decision is installer-specific, leaving project pins and temporary installs untouched.

## Applies to

**Targets:** [CLI Maintenance](../../../../packages/supporting/cli-maintenance/specs/cli-maintenance.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/ownership-precedes-release-selection`.

## Evidence

Memory checks using example (per-change).
