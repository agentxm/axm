---
type: requirement-spec
id: cli_agents_list_reports-instruction-status
verification:
  - name: "Platform checks in reports-instruction-status.test.ts"
    source: ../../../../../apps/cli/src/root/agents/reports-instruction-status.test.ts
---

# Agent inventory distinguishes configured agents, detection and instruction status

## Statement

The human agent inventory shall distinguish configuration from detection, label the state of instruction files as instructions, and direct an empty selection to the supported agent catalog.

## Applies to

**Targets:** [AXM CLI](../../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent present on the machine may have no role in a particular workspace. Its presence alone cannot decide the scope of a change.

### Origin

Established as `cli/agents/list/reports-instruction-status`.

- [`cli/agents/list/reports-configured-detected-and-available-agents`](reports-configured-detected-and-available-agents.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

The command reads configuration and detects agents in an isolated workspace with a controlled executable resolver.
