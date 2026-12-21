---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/adopt/preview-is-pure.requirement.spec.md#mcp-adoption-preview-describes-the-change-without-changing-workspace-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# MCP adoption preview describes the change without changing workspace state

## Statement

When mcps adopt previews unmanaged native connections, it shall count the selected connections in a successful batch and describe the inline ownership transfers and blockers without changing settings, the lockfile, any authored extension, or any native agent MCP configuration.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/mcps/adopt/preview-is-pure`.

- [`cli/mcps/adopt/adoption-reaches-every-configured-agent`](<cli-mcps-adopt-adoption-reaches-every-configured-agent.requirement.spec-report.md>)

- [`cli/mcps/import/preview-is-pure`](<cli-mcps-import-preview-is-pure.requirement.spec-report.md>)

## Evidence

Runs the built CLI to observe inline MCP lifecycle argv, exit codes, JSON envelopes, connection counts in adoption previews, and native files, and invokes the built error runtime with a synthetic secret to establish redaction in human verbose and debug modes.

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

## Verification

- [Acceptance platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/configuration/mcp-adoption/preview-is-pure.test.ts>)
- [Additional process checks in command.e2e.test.ts](<../../apps/cli-e2e/src/command.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/adopt/preview-is-pure.requirement.spec.md#mcp-adoption-preview-describes-the-change-without-changing-workspace-state>)
