---
type: requirement-spec
id: cli_upgrade_discloses-resolved-ownership-before-mutation
verification:
  - name: "Memory checks in discloses-resolved-ownership-before-mutation.test.ts"
    source: ../../../../apps/cli/src/root/upgrade/discloses-resolved-ownership-before-mutation.test.ts
---

# Upgrade discloses the installer it resolved and the version it selected before mutating

## Statement

Upgrade shall disclose the install method it detected and the version it selected before it performs the first mutation, and shall disclose both without performing any mutation when asked for a preview.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A failed replacement can leave the user without a working command. The distribution channel and installed version affect which recovery is safe.

### Origin

Established as `cli/upgrade/discloses-resolved-ownership-before-mutation`.

- [`cli/upgrade/ownership-precedes-release-selection`](ownership-precedes-release-selection.requirement.spec.md)

## Evidence

Memory checks using example (per-change).
