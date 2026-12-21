---
type: requirement-spec
id: cli_native-projections-compare-by-decoded-value
verification:
  - name: "Platform checks in native-projections-compare-by-decoded-value.test.ts"
    source: ../../../packages/core/workspace-features/src/sync/native-projections-compare-by-decoded-value.test.ts
---

# Structured native configuration changes follow values rather than formatting

## Statement

When a structured native projection is re-serialized with an equivalent decoded value, reconciliation shall report it current and preserve the file, and when its decoded value diverges from the desired configuration, reconciliation shall report the divergence in preview and restore the desired value on apply if every native option can be represented. A conflicting Antigravity endpoint or an option AXM cannot preserve shall block both preview and application.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

An inline connection and a Pack-supplied Registry connection are the two ways a structured MCP projection enters desired state, so one of each stands for every structured native projection.

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Agent interoperability](../../axm.system.spec.md#agent-interoperability)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/native-projections-compare-by-decoded-value`.

- [`cli/projection-currency-follows-state-authority`](projection-currency-follows-state-authority.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
