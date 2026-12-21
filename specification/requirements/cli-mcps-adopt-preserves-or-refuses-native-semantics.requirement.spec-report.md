---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/adopt/preserves-or-refuses-native-semantics.requirement.spec.md#native-mcp-adoption-preserves-or-refuses-every-invocation-field"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native MCP adoption preserves or refuses every invocation field

## Statement

AXM shall adopt native MCP configuration only when every field's supported transport, literal or symbolic value, activation and directory meaning can be preserved, and shall report unsupported fields and literal credentials without silently replacing or dropping them.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/adopt/preserves-or-refuses-native-semantics`.

- Supersedes `cli/mcps/import/preserves-or-refuses-native-semantics`.

## Evidence

Memory checks using decision-table, example (per-change).

## Verification

- [Memory checks in preserves-or-refuses-native-semantics.test.ts](<../../packages/core/workspace-features/src/configuration/mcp-adoption/preserves-or-refuses-native-semantics.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/adopt/preserves-or-refuses-native-semantics.requirement.spec.md#native-mcp-adoption-preserves-or-refuses-every-invocation-field>)
