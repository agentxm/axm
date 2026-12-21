---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/lockfile/refuses-ambiguous-declarations.requirement.spec.md#accepted-lockfile-declarations-cannot-disappear-through-key-collisions"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Accepted lockfile declarations cannot disappear through key collisions

## Statement

AXM shall reject duplicate dependency names within a retained Pack and invalid local binding names before normalization. Every accepted binding and projection unit shall remain an own entry through decoding and encoding, including valid names that coincide with JavaScript prototype properties.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/lockfile/refuses-ambiguous-declarations`.

## Evidence

Memory checks using example, decision-table (per-change).

## Verification

- [Memory checks in refuses-ambiguous-declarations.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/desired/lockfile/refuses-ambiguous-declarations.test.ts>)

---

[View source](<../../specs/requirements/workspace/lockfile/refuses-ambiguous-declarations.requirement.spec.md#accepted-lockfile-declarations-cannot-disappear-through-key-collisions>)
