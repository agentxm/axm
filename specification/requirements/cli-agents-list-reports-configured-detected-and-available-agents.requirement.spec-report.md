---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/agents/list/reports-configured-detected-and-available-agents.requirement.spec.md#agent-inventory-distinguishes-configuration-from-detection"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Agent inventory distinguishes configuration from detection

## Statement

When a person lists coding agents, AXM shall distinguish configured membership from project and workstation evidence, identify their catalog lifecycle using the published lifecycle vocabulary, report instruction health from the shared instruction-status vocabulary or manual management for configured agents and null for unconfigured agents, show their union by default, and restrict the results to detected agents or include every catalog agent and distinguish configurable from hosted agents when the respective selection is requested; combined filters shall show detected agents from the whole catalog. Shared Google customization files alone shall not establish the presence of any particular Google client.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent present on the machine may have no role in a particular workspace. Its presence alone cannot decide the scope of a change.

### Origin

Established as `cli/agents/list/reports-configured-detected-and-available-agents`.

- [`packages/core/workspace-features/src/configuration/membership/configure-agents.ts`](<../../packages/core/workspace-features/src/configuration/membership/configure-agents.ts>)

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

Native agent detection, filtered answers and membership configuration are observed in the disposable selected workspace.

## Verification

- [Acceptance platform checks in reports-configured-detected-and-available-agents.test.ts](<../../packages/core/workspace-features/src/configuration/membership/reports-configured-detected-and-available-agents.test.ts>)
- [Additional process checks in workspace-agent-selection.e2e.test.ts](<../../apps/cli-e2e/src/workspace-agent-selection.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/agents/list/reports-configured-detected-and-available-agents.requirement.spec.md#agent-inventory-distinguishes-configuration-from-detection>)
