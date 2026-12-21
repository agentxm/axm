---
type: requirement-spec
id: workspace_instructions_aliases-follow-shared-surface-writes
verification:
  - name: "Platform checks in aliases-follow-shared-surface-writes.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/activation/aliases-follow-shared-surface-writes.test.ts
---

# Shared instruction-surface writes update owned aliases

## Statement

When an operation rewrites a contributed region of the canonical instruction file while instruction-file management is enabled, AXM shall leave every owned alias current in that same operation and shall refuse the operation before writing when an alias target is unowned or the managed ignore region is unrecognizable.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `workspace/instructions/aliases-follow-shared-surface-writes`.

## Evidence

Platform checks using example (per-change).

Lifecycle operations and scoped sync write real workspace files; the examples inspect the canonical file and alias after the same transaction.
