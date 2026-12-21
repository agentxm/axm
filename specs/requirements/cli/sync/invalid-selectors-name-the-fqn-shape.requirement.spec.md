---
type: requirement-spec
id: cli_sync_invalid-selectors-name-the-fqn-shape
verification:
  - name: "Platform checks in invalid-selectors-name-the-fqn-shape.test.ts"
    source: ../../../../packages/core/workspace-features/src/sync/invalid-selectors-name-the-fqn-shape.test.ts
---

# Sync distinguishes malformed selectors from absent extensions

## Statement

Sync shall reject a malformed target with a validation diagnostic naming @owner/type/name and suggesting axm list, without changing workspace state. A valid fully qualified name absent from desired state shall remain not_found.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/invalid-selectors-name-the-fqn-shape`.

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
