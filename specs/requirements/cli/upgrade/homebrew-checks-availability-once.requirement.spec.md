---
type: requirement-spec
id: cli_upgrade_homebrew-checks-availability-once
verification:
  - name: "Memory checks in homebrew-checks-availability-once.test.ts"
    source: ../../../../apps/cli/src/root/upgrade/homebrew-checks-availability-once.test.ts
---

# Homebrew checks selected-version availability once

## Statement

When a Homebrew-owned installation requires mutation, upgrade shall perform at most one explicit metadata refresh and one formula query, then either proceed on an exact match or stop without polling for publication.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/homebrew-checks-availability-once`.

- [`cli/upgrade/installer-availability-gates-mutation`](installer-availability-gates-mutation.requirement.spec.md)

## Evidence

Memory checks using example (per-change).
