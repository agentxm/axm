---
type: requirement-spec
id: workspace_acquired-tree-is-bounded
verification:
  - name: "Platform checks in acquired-tree-is-bounded.test.ts"
    source: ../../../packages/core/workspace-kernel/src/acquisition/acquired-tree-is-bounded.test.ts
---

# Acquired source trees are measured before retention

## Statement

AXM shall measure the bytes and entries of an acquired source tree before retaining it for apply and refuse content that exceeds either finite limit.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/acquired-tree-is-bounded`.

- [`docs/architecture/workspace/execution.md`](../../../docs/architecture/workspace/execution.md)

## Evidence

Platform checks using boundary-value, example (per-change).

A temporary source tree makes byte and entry admission observable before a staged source can be retained.
