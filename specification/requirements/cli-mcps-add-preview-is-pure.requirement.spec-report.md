---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/mcps/add/preview-is-pure.requirement.spec.md#inline-mcp-connection-add-preview-describes-the-entry-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Inline MCP connection add preview describes the entry without changing any state

## Statement

When mcps add runs in preview mode for an inline MCP connection the workspace does not yet configure, it shall describe configuring a connection and report the settings entry and native realization it would apply with a previewed outcome and shall not change settings, native MCP configuration, or any other workspace state.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/mcps/add/preview-is-pure`.

- [`cli/mcps/add/records-and-realizes-inline-configuration`](<cli-mcps-add-records-and-realizes-inline-configuration.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

## Verification

- [Platform checks in add-preview-is-pure.test.ts](<../../packages/core/workspace-features/src/configuration/inline-mcp/add-preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/mcps/add/preview-is-pure.requirement.spec.md#inline-mcp-connection-add-preview-describes-the-entry-without-changing-any-state>)
