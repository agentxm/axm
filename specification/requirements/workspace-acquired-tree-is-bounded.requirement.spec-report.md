---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/acquired-tree-is-bounded.requirement.spec.md#acquired-source-trees-are-measured-before-retention"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Acquired source trees are measured before retention

## Statement

AXM shall measure the bytes and entries of an acquired source tree before retaining it for apply and refuse content that exceeds either finite limit.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/acquired-tree-is-bounded`.

- [`docs/architecture/workspace/execution.md`](<../../docs/architecture/workspace/execution.md>)

## Evidence

Platform checks using boundary-value, example (per-change).

A temporary source tree makes byte and entry admission observable before a staged source can be retained.

## Verification

- [Platform checks in acquired-tree-is-bounded.test.ts](<../../packages/core/workspace-kernel/src/acquisition/acquired-tree-is-bounded.test.ts>)

---

[View source](<../../specs/requirements/workspace/acquired-tree-is-bounded.requirement.spec.md#acquired-source-trees-are-measured-before-retention>)
