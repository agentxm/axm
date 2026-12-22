---
generated_by: dotspec
type: system-quality-attribute-spec-report
source: "../../../specs/quality/functional-correctness/functional-correctness.quality-attribute.spec.md#functional-correctness"
---
[AXM](<../../axm.system.spec-report.md>) › [Quality attributes](<../../axm.system.spec-report.md#quality-attributes>)

# Functional correctness

## Definition

The command's result, exit status, and resulting workspace should agree with the user's
request. A successful exit alone cannot establish that an extension is usable by its
configured agent.

Start with the accepted rule for the operation. Identify what the user asked to change,
what AXM derives from it, and which existing state the command must preserve. Check the
reported outcome against an independent observation at the boundary the rule concerns.
For a lifecycle change that can affect the lock, installed material, and native projections,
inspect each affected surface. For a settled operation, verify the promised no-op behavior.
[Specification catalog](<../../axm.system.spec-report.md>), [workspace invariants](<../../../docs/architecture/workspace/invariants.md>).

**Example.** Remove one of two installed Packs that share a Skill. Verify the removed Pack's
exclusive members follow its removal semantics, the other Pack's Skill remains installed
and usable, and the reported changes agree. This catches an implementation that calculates
the right extension count while leaving the wrong link on disk.

---

[View source](<../../../specs/quality/functional-correctness/functional-correctness.quality-attribute.spec.md#functional-correctness>)
