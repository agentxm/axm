---
type: requirement-spec
id: workspace_knowledge_relative-links-require-compatible-native-bases
verification:
  - name: "Platform checks in relative-links-require-compatible-native-bases.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/projection/knowledge/relative-links-require-compatible-native-bases.test.ts
---

# Knowledge relative links require compatible native instruction bases

## Statement

When publishing Knowledge discovery through native instruction aliases, AXM shall verify that relative links have the same resolved base for every configured applicable reader, or refuse before mutation when a differing native base lacks evidenced link-resolution semantics; a populated conditional alias with unknown applicability shall not be treated as safely absent.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `workspace/knowledge/relative-links-require-compatible-native-bases`.

## Evidence

Platform checks using example (per-change).

Real temporary directories and aliases expose relative-link base differences.
