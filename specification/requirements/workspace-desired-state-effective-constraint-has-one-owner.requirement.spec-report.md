---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/desired-state/effective-constraint-has-one-owner.requirement.spec.md#one-effective-constraint-decides-the-version-of-every-desired-extension"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# One effective constraint decides the version of every desired extension

## Statement

The desired state shall give each desired extension one effective constraint that intersects its direct declaration with the range of every Pack that requires it and names every contributor, shall judge a Registry version that no contributor constrains exactly as `*` judges it, and when no version satisfies that intersection it shall report one conflict naming every contributor rather than letting any contributor's range win.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/desired-state/effective-constraint-has-one-owner`.

- [`docs/architecture/workspace/invariants.md`](<../../docs/architecture/workspace/invariants.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in effective-constraint-has-one-owner.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/workspace/effective-constraint-has-one-owner.test.ts>)

---

[View source](<../../specs/requirements/workspace/desired-state/effective-constraint-has-one-owner.requirement.spec.md#one-effective-constraint-decides-the-version-of-every-desired-extension>)
