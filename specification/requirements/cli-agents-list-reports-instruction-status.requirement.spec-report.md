---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/agents/list/reports-instruction-status.requirement.spec.md#agent-inventory-distinguishes-configured-agents-detection-and-instruction-status"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Agent inventory distinguishes configured agents, detection and instruction status

## Statement

The human agent inventory shall distinguish configuration from detection, label the state of instruction files as instructions, and direct an empty selection to the supported agent catalog.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent present on the machine may have no role in a particular workspace. Its presence alone cannot decide the scope of a change.

### Origin

Established as `cli/agents/list/reports-instruction-status`.

- [`cli/agents/list/reports-configured-detected-and-available-agents`](<cli-agents-list-reports-configured-detected-and-available-agents.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

The command reads configuration and detects agents in an isolated workspace with a controlled executable resolver.

## Verification

- [Platform checks in reports-instruction-status.test.ts](<../../apps/cli/src/root/agents/reports-instruction-status.test.ts>)

---

[View source](<../../specs/requirements/cli/agents/list/reports-instruction-status.requirement.spec.md#agent-inventory-distinguishes-configured-agents-detection-and-instruction-status>)
