---
type: requirement-spec
id: cli_mcps_inline-entries-are-authoritative-as-authored
verification:
  - name: "Platform checks in inline-mcp-entries-are-authoritative-as-authored.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/workspace-state/desired/settings/inline-mcp-entries-are-authoritative-as-authored.test.ts
---

# Inline MCP entries stay authoritative exactly as authored

## Statement

An inline MCP entry authored in axm.json shall remain the authoritative configuration exactly as written when other entries are changed, shall be carried as inline authority in desired state, and shall never gain an accepted resolution.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/inline-entries-are-authoritative-as-authored`.

- [`cli/mcps/projects-to-every-configured-agent`](projects-to-every-configured-agent.requirement.spec.md)
- Supersedes `cli/mcps/inline-authority-is-operation-coherent`.

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
