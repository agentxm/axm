---
type: requirement-spec
id: workspace_cross-filesystem-source-publishes
verification:
  - name: "Process checks in cross-filesystem-source-publishes.test.ts"
    source: ../../../packages/core/workspace-kernel/src/acquisition/cross-filesystem-source-publishes.test.ts
---

# A source on another filesystem publishes through sibling staging

## Statement

AXM shall copy a verified source tree from a different filesystem into canonical sibling staging before publishing it, so cross-filesystem rename restrictions cannot leave a partial canonical package.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/cross-filesystem-source-publishes`.

- [`docs/architecture/workspace/execution.md`](../../../docs/architecture/workspace/execution.md)

## Evidence

Process checks using example (per-change).

Separate tmpfs and ordinary temporary directories expose real cross-filesystem rename constraints while the canonical staging and backup paths remain inspectable.
