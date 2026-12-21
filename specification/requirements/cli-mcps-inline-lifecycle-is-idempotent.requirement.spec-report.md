---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/inline-lifecycle-is-idempotent.requirement.spec.md#repeating-an-inline-mcp-connection-addition-is-a-successful-no-op"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Repeating an inline MCP connection addition is a successful no-op

## Statement

When an inline MCP connection is added again with an identical definition, whatever transport it carries, or its removal is repeated after it is already gone, AXM shall report a no-op outcome and shall change neither the recorded entry nor its native projection.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A connection can refer to local executable behavior or a remote service. People need to distinguish the connection they approved from other entries sharing a name.

### Origin

Established as `cli/mcps/inline-lifecycle-is-idempotent`.

- [`cli/mcps/add/records-and-realizes-inline-configuration`](<cli-mcps-add-records-and-realizes-inline-configuration.requirement.spec-report.md>)

- [`cli/uninstall/is-idempotent`](<cli-uninstall-is-idempotent.requirement.spec-report.md>)

## Evidence

Runs the built CLI to observe inline MCP lifecycle argv, exit codes, JSON envelopes, connection counts in adoption previews, and native files, and invokes the built error runtime with a synthetic secret to establish redaction in human verbose and debug modes.

Platform checks using decision-table (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

## Verification

- [Acceptance platform checks in inline-lifecycle-is-idempotent.test.ts](<../../packages/core/workspace-features/src/configuration/inline-mcp/inline-lifecycle-is-idempotent.test.ts>)
- [Additional process checks in command.e2e.test.ts](<../../apps/cli-e2e/src/command.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/inline-lifecycle-is-idempotent.requirement.spec.md#repeating-an-inline-mcp-connection-addition-is-a-successful-no-op>)
