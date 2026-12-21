---
type: requirement-spec
id: workspace_extension-directory-copy-is-bounded
verification:
  - name: "Platform checks in extension-directory-copy-is-bounded.test.ts"
    source: ../../../packages/core/workspace-kernel/src/acquisition/extension-directory-copy-is-bounded.test.ts
---

# Extension directory copies have finite byte and entry limits

## Statement

AXM shall reject an extension directory that exceeds finite byte or entry limits before writing its target tree and stream admitted content with bounded filesystem work.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/extension-directory-copy-is-bounded`.

- [`docs/architecture/workspace/execution.md`](../../../docs/architecture/workspace/execution.md)

## Evidence

Platform checks using boundary-value, example (per-change).

A temporary source and destination make the copied bytes, entry count, typed refusal, and absence of target writes directly observable.
