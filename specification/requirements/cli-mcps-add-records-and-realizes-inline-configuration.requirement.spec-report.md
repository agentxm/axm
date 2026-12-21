---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/add/records-and-realizes-inline-configuration.requirement.spec.md#adding-an-inline-mcp-connection-records-it-as-authored-configuration-and-realizes-it"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Adding an inline MCP connection records it as authored configuration and realizes it

## Statement

When an inline MCP connection is added by command or url, AXM shall record it in axm.json as authored configuration, realize it in the native configuration of configured agents that can represent it, and report the applied change.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/add/records-and-realizes-inline-configuration`.

- [`cli/mcps/inline-lifecycle-is-idempotent`](<cli-mcps-inline-lifecycle-is-idempotent.requirement.spec-report.md>)

- [`cli/mcps/projects-to-every-configured-agent`](<cli-mcps-projects-to-every-configured-agent.requirement.spec-report.md>)

- [`cli/mcps/inline-entries-are-authoritative-as-authored`](<cli-mcps-inline-entries-are-authoritative-as-authored.requirement.spec-report.md>)

- [`packages/core/workspace-features/src/configuration/inline-mcp/add-inline-mcp-server.ts`](<../../packages/core/workspace-features/src/configuration/inline-mcp/add-inline-mcp-server.ts>)

- [`apps/cli/help/topics/mcps.md`](<../../apps/cli/help/topics/mcps.md>)

## Evidence

Runs the built CLI to observe inline MCP lifecycle argv, exit codes, JSON envelopes, connection counts in adoption previews, and native files, and invokes the built error runtime with a synthetic secret to establish redaction in human verbose and debug modes.

Platform checks using decision-table (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.

## Verification

- [Acceptance platform checks in add-records-and-realizes-inline-configuration.test.ts](<../../packages/core/workspace-features/src/configuration/inline-mcp/add-records-and-realizes-inline-configuration.test.ts>)
- [Additional process checks in workspace-mcp-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts>)
- [Additional process checks in command.e2e.test.ts](<../../apps/cli-e2e/src/command.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/add/records-and-realizes-inline-configuration.requirement.spec.md#adding-an-inline-mcp-connection-records-it-as-authored-configuration-and-realizes-it>)
