---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/disk-exhaustion-preserves-canonical.requirement.spec.md#disk-exhaustion-during-staging-preserves-the-prior-canonical-package"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Disk exhaustion during staging preserves the prior canonical package

## Statement

AXM shall preserve the prior complete canonical package and remove incomplete sibling staging when a disk-full write fails, so a later retry can publish the source successfully.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/disk-exhaustion-preserves-canonical`.

- [`docs/architecture/workspace/execution.md`](<../../docs/architecture/workspace/execution.md>)

## Evidence

Platform checks using fault-injection, example (per-change).

A real temporary filesystem with one injected ENOSPC sink failure exposes the canonical, staging, backup, and retry outcomes without filling the host disk.

## Verification

- [Platform checks in disk-exhaustion-preserves-canonical.test.ts](<../../packages/core/workspace-kernel/src/acquisition/disk-exhaustion-preserves-canonical.test.ts>)

---

[View source](<../../specs/requirements/workspace/disk-exhaustion-preserves-canonical.requirement.spec.md#disk-exhaustion-during-staging-preserves-the-prior-canonical-package>)
