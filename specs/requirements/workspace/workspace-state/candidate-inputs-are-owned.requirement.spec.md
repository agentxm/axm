---
type: requirement-spec
id: workspace_workspace-state_candidate-inputs-are-owned
verification:
  - name: "Memory checks in candidate-inputs-are-owned.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/workspace-state/workspace/candidate-inputs-are-owned.test.ts
---

# Candidate evaluations own their input evidence

## Statement

A candidate evaluation shall own its settings, inherited bindings, accepted resolutions and proposed Pack documents; mutating caller inputs or returned input evidence shall not change an existing evaluation; capturing changed inputs shall produce the changed evaluation, including at the same proposed document path; decoded URL and extended BigInt and Date values shall retain their values and types.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/workspace-state/candidate-inputs-are-owned`.

## Evidence

Memory checks using example (per-change).

Production input collection and graph evaluation consume validated domain documents; ownership and proposal identity require no filesystem or transport.
