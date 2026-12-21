---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/agents/capabilities/describes-native-support-and-axm-integration.requirement.spec.md#agent-capabilities-distinguish-native-support-from-axm-integration"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Agent capabilities distinguish native support from AXM integration

## Statement

When a person inspects a coding agent’s capabilities, AXM shall report native availability separately from AXM integration and qualified installability, distinguish scoped source review from attributable execution verification, expose missing evidence and its age against the quarterly review budget for every capability, preserve declared native locations and conditions, and report the agent’s lifecycle rather than treating a retired agent as unknown. Permission guidance shall name the applicable surface and the destination for the selected scope.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

Claude Code models native Skill support that AXM integrates with, and a Hook surface AXM writes for it; Pi models natively-supported, plugin-only, and unresolved surfaces in one agent.

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent present on the machine may have no role in a particular workspace. Its presence alone cannot decide the scope of a change.

### Origin

Established as `cli/agents/capabilities/describes-native-support-and-axm-integration`.

- `apps/cli/src/root/agents/capabilities.test.ts`

- [`apps/cli/src/root/agents/capabilities.ts`](<../../apps/cli/src/root/agents/capabilities.ts>)

## Evidence

Memory checks using example (per-change).

The report is assembled from the shipped capability catalog and emitted through the machine Output; it reads no workspace, so the handler over a captured Output is the whole subject.

These cases inspect AXM's catalog report; they do not establish that the named vendors or plugins currently realize the modeled behavior. To close this gap, verify vendor interoperability through separately identified vendor/runtime evidence when making that claim.

The current catalog provides no planned or unknown AXM-support row for this handler to report; those distinctions retain producer-only fixture evidence. To close this gap, exercise a real catalog row or an explicitly controlled production catalog input for each missing report distinction.

## Verification

- [Memory checks in describes-native-support-and-axm-integration.test.ts](<../../apps/cli/src/root/agents/capabilities/describes-native-support-and-axm-integration.test.ts>)

---

[View source](<../../specs/requirements/cli/agents/capabilities/describes-native-support-and-axm-integration.requirement.spec.md#agent-capabilities-distinguish-native-support-from-axm-integration>)
