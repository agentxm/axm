---
type: requirement-spec
id: cli_mcps_add_records-and-realizes-inline-configuration
verification:
  - name: "Acceptance platform checks in add-records-and-realizes-inline-configuration.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/inline-mcp/add-records-and-realizes-inline-configuration.test.ts
  - name: "Additional process checks in workspace-mcp-observations.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts
  - name: "Additional process checks in command.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/command.e2e.test.ts
---

# Adding an inline MCP connection records it as authored configuration and realizes it

## Statement

When an inline MCP connection is added by command or url, AXM shall record it in axm.json as authored configuration, realize it in the native configuration of configured agents that can represent it, and report the applied change.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/add/records-and-realizes-inline-configuration`.

- [`cli/mcps/inline-lifecycle-is-idempotent`](../inline-lifecycle-is-idempotent.requirement.spec.md)

- [`cli/mcps/projects-to-every-configured-agent`](../projects-to-every-configured-agent.requirement.spec.md)

- [`cli/mcps/inline-entries-are-authoritative-as-authored`](../inline-entries-are-authoritative-as-authored.requirement.spec.md)

- [`packages/core/workspace-features/src/configuration/inline-mcp/add-inline-mcp-server.ts`](../../../../../packages/core/workspace-features/src/configuration/inline-mcp/add-inline-mcp-server.ts)

- [`apps/cli/help/topics/mcps.md`](../../../../../apps/cli/help/topics/mcps.md)

## Evidence

Runs the built CLI to observe inline MCP lifecycle argv, exit codes, JSON envelopes, connection counts in adoption previews, and native files, and invokes the built error runtime with a synthetic secret to establish redaction in human verbose and debug modes.

Platform checks using decision-table (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.
