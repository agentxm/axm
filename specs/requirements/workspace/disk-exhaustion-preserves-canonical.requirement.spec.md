---
type: requirement-spec
id: workspace_disk-exhaustion-preserves-canonical
verification:
  - name: "Platform checks in disk-exhaustion-preserves-canonical.test.ts"
    source: ../../../packages/core/workspace-kernel/src/acquisition/disk-exhaustion-preserves-canonical.test.ts
---

# Disk exhaustion during staging preserves the prior canonical package

## Statement

AXM shall preserve the prior complete canonical package and remove incomplete sibling staging when a disk-full write fails, so a later retry can publish the source successfully.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/disk-exhaustion-preserves-canonical`.

- [`docs/architecture/workspace/execution.md`](../../../docs/architecture/workspace/execution.md)

## Evidence

Platform checks using fault-injection, example (per-change).

A real temporary filesystem with one injected ENOSPC sink failure exposes the canonical, staging, backup, and retry outcomes without filling the host disk.
