---
type: requirement-spec
id: workspace_acquisition_refuses-copy-source-overlap
verification:
  - name: "Platform checks in refuses-copy-source-overlap.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/acquisition/refuses-copy-source-overlap.test.ts
---

# Physical overlap never copies extension bytes back into their source

## Statement

Before copying extension content, AXM shall refuse source and destination trees that physically coincide or contain one another, including directory aliases and a destination leaf link to the source, without modifying the source bytes or destination entries.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/acquisition/refuses-copy-source-overlap`.

## Evidence

Platform checks using example (per-change).

Production acquisition resolves physical source and destination paths in native temporary directories; alias overlap refusal and unchanged bytes are observed on disk.
