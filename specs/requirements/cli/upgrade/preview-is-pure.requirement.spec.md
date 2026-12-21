---
type: requirement-spec
id: cli_upgrade_preview-is-pure
verification:
  - name: "Memory checks in preview-is-pure.test.ts"
    source: ../../../../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/preview-is-pure.test.ts
---

# Upgrade preview resolves the installation change without performing it

## Statement

When upgrade runs in preview mode against an installation with a newer promoted release, it shall report the installer, the target, and the command it would run with a previewed outcome and shall invoke no installer command, persist no install metadata, and write no update-check cache.

## Applies to

**Targets:** [CLI Maintenance](../../../../packages/supporting/cli-maintenance/specs/cli-maintenance.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/upgrade/preview-is-pure`.

- [`cli/upgrade/discloses-resolved-ownership-before-mutation`](discloses-resolved-ownership-before-mutation.requirement.spec.md)

## Evidence

Memory checks using example (per-change).
