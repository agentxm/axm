---
type: requirement-spec
id: cli_mcps_adopt_preserves-or-refuses-native-semantics
verification:
  - name: "Memory checks in preserves-or-refuses-native-semantics.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/mcp-adoption/preserves-or-refuses-native-semantics.test.ts
---

# Native MCP adoption preserves or refuses every invocation field

## Statement

AXM shall adopt native MCP configuration only when every field's supported transport, literal or symbolic value, activation and directory meaning can be preserved, and shall report unsupported fields and literal credentials without silently replacing or dropping them.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/adopt/preserves-or-refuses-native-semantics`.

- Supersedes `cli/mcps/import/preserves-or-refuses-native-semantics`.

## Evidence

Memory checks using decision-table, example (per-change).
