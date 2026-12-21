---
type: requirement-spec
id: cli_check_inline-connection-evidence
verification:
  - name: "Platform checks in inline-connection-evidence.test.ts"
    source: ../../../../apps/cli/src/root/check/inline-connection-evidence.test.ts
---

# Local checks and inspection identify inline MCP connections

## Statement

Check shall count local MCP connections separately from extensions. Show shall identify the editing location and agent configuration status of an inline connection without presenting package content, version or lockfile fields.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/inline-connection-evidence`.

- [`cli/mcps/list/local-name-source-and-resolution-are-distinct`](../mcps/list/local-name-source-and-resolution-are-distinct.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Local checks observe native agent configuration and render inspection evidence from a temporary project.
