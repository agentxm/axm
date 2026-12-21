---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/sync/unreadable-agent-configuration-prevents-reconciliation.requirement.spec.md#unreadable-agent-configuration-prevents-reconciliation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unreadable agent configuration prevents reconciliation

## Statement

When an agent skill-directory configuration source cannot be read, or an agent's native MCP configuration file cannot be decoded as the configuration its format requires, AXM shall report the configuration failure before changing workspace or agent files, without treating the agent's outputs as absent or already reconciled.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

A JSON MCP configuration whose root is an array is the smallest file that parses but is not the map the format requires, so it stands for every undecodable native MCP configuration.

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/unreadable-agent-configuration-prevents-reconciliation`.

## Evidence

Platform checks using decision-table, example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Platform checks in unreadable-agent-configuration-prevents-reconciliation.test.ts](<../../packages/core/workspace-features/src/sync/unreadable-agent-configuration-prevents-reconciliation.test.ts>)

---

[View source](<../../specs/requirements/cli/sync/unreadable-agent-configuration-prevents-reconciliation.requirement.spec.md#unreadable-agent-configuration-prevents-reconciliation>)
