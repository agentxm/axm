---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/projections/native-regions-follow-planned-target.requirement.spec.md#native-rule-and-knowledge-regions-follow-the-planned-instruction-target"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native Rule and Knowledge regions follow the planned instruction target

## Statement

AXM shall create, replace or withdraw a named Rule or Knowledge region only in the instruction target planned by the selected scope's settings, resolved physically and contained within its native roots, and shall leave every other file, including one with a same-named fence, untouched. A region whose recorded generation is current shall not be rewritten, whatever its body now holds; a missing or stale row shall make AXM rewrite the region once and record its generation and written-body digest. AXM shall preserve the file's foreign content and line endings, append a new region at the end of the file, ignore fences inside fenced code, refuse duplicate, nested, interleaved or unpaired fences naming the region and the problem, and restore the precise insertion baseline only for an eligible new region followed by its unchanged withdrawal. Withdrawing an absent region shall converge by withdrawing its row, and a retarget shall withdraw the rows of the previous target without touching its bytes. Explicit adoption shall bind to unchanged observed bytes, record the region's current generation and body digest, and write no file. Preview and application shall report when the entire rendered instruction file exceeds the configured reader’s UTF-8 byte limit, including local file references that the reader expands, without truncating the output.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/projections/native-regions-follow-planned-target`.

- [`cli/install/preserves-unrelated-and-unowned-state`](<cli-install-preserves-unrelated-and-unowned-state.requirement.spec-report.md>)
- Supersedes `workspace/projections/native-regions-preserve-scoped-authority`.

## Evidence

Platform checks using example, decision-table (per-change).

Physical aliases and exact instruction bytes require real temporary filesystem observations.

## Verification

- [Platform checks in native-regions-follow-planned-target.test.ts](<../../packages/core/workspace-kernel/src/projection/native-regions-follow-planned-target.test.ts>)

---

[View source](<../../specs/requirements/workspace/projections/native-regions-follow-planned-target.requirement.spec.md#native-rule-and-knowledge-regions-follow-the-planned-instruction-target>)
