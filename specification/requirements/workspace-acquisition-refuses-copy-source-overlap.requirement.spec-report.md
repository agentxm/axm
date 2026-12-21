---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/acquisition/refuses-copy-source-overlap.requirement.spec.md#physical-overlap-never-copies-extension-bytes-back-into-their-source"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Physical overlap never copies extension bytes back into their source

## Statement

Before copying extension content, AXM shall refuse source and destination trees that physically coincide or contain one another, including directory aliases and a destination leaf link to the source, without modifying the source bytes or destination entries.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/acquisition/refuses-copy-source-overlap`.

## Evidence

Platform checks using example (per-change).

Production acquisition resolves physical source and destination paths in native temporary directories; alias overlap refusal and unchanged bytes are observed on disk.

## Verification

- [Platform checks in refuses-copy-source-overlap.test.ts](<../../packages/core/workspace-kernel/src/acquisition/refuses-copy-source-overlap.test.ts>)

---

[View source](<../../specs/requirements/workspace/acquisition/refuses-copy-source-overlap.requirement.spec.md#physical-overlap-never-copies-extension-bytes-back-into-their-source>)
