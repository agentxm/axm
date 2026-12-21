---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/inline-entries-are-authoritative-as-authored.requirement.spec.md#inline-mcp-entries-stay-authoritative-exactly-as-authored"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Inline MCP entries stay authoritative exactly as authored

## Statement

An inline MCP entry authored in axm.json shall remain the authoritative configuration exactly as written when other entries are changed, shall be carried as inline authority in desired state, and shall never gain an accepted resolution.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/inline-entries-are-authoritative-as-authored`.

- [`cli/mcps/projects-to-every-configured-agent`](<cli-mcps-projects-to-every-configured-agent.requirement.spec-report.md>)
- Supersedes `cli/mcps/inline-authority-is-operation-coherent`.

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in inline-mcp-entries-are-authoritative-as-authored.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/desired/settings/inline-mcp-entries-are-authoritative-as-authored.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/inline-entries-are-authoritative-as-authored.requirement.spec.md#inline-mcp-entries-stay-authoritative-exactly-as-authored>)
