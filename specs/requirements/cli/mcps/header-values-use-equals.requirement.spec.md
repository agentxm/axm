---
type: requirement-spec
id: cli_mcps_header-values-use-equals
verification:
  - name: "Process checks in mcp-header-values-use-equals.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/mcp-header-values-use-equals.e2e.test.ts
---

# Inline MCP header inputs split on their first equals sign

## Statement

The mcps add --header option shall accept NAME=VALUE, preserving equals signs and colons in VALUE. The --header-env option shall retain NAME=ENV_NAME symbolic references. Preview shall describe the same connection without writes. Missing equals separators and duplicate header names ignoring case shall fail as usage errors without changing the workspace.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/header-values-use-equals`.

- [`cli/mcps/add/records-and-realizes-inline-configuration`](add/records-and-realizes-inline-configuration.requirement.spec.md)

## Evidence

Process checks using example, decision-table (per-change).

The built CLI observes parsing of repeated public flag values, the persisted connection, and refusal without writes.
