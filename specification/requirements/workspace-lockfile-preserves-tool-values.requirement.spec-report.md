---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/lockfile/preserves-tool-values.requirement.spec.md#lockfile-writes-preserve-tool-owned-toml-values-and-their-kinds"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lockfile writes preserve tool-owned TOML values and their kinds

## Statement

Every successful AXM lockfile write shall preserve the latest tool namespaces, scalar kinds, signed 64-bit integer values, binary64 float values including negative zero, temporal kinds and fractional precision, keys, empty containers, and array order. Invalid or unrepresentable prior tool values shall fail before replacement, never authorize dropping tool data. Tool values shall not influence accepted resolution. Replacing an unchanged accepted-resolution document shall preserve its authored bytes and file identity without rewriting it.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/lockfile/preserves-tool-values`.

## Evidence

Proves the shipped command wiring emits exit 9 and one structured error document, refuses a newer axm.lock with upgrade guidance without changing project bytes, and preserves typed tool values through an install while rejecting an unrepresentable value without overwriting prior bytes.

Platform checks using example, decision-table (per-change).

Actual locked filesystem writes establish preservation and refusal without replacement.

## Verification

- [Acceptance platform checks in preserves-tool-values.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/desired/lockfile/preserves-tool-values.test.ts>)
- [Additional process checks in workspace-lockfile-rejections.e2e.test.ts](<../../apps/cli-e2e/src/workspace-lockfile-rejections.e2e.test.ts>)

---

[View source](<../../specs/requirements/workspace/lockfile/preserves-tool-values.requirement.spec.md#lockfile-writes-preserve-tool-owned-toml-values-and-their-kinds>)
