---
type: requirement-spec
id: cli_mcps_add_preview-is-pure
verification:
  - name: "Platform checks in add-preview-is-pure.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/inline-mcp/add-preview-is-pure.test.ts
---

# Inline MCP connection add preview describes the entry without changing any state

## Statement

When mcps add runs in preview mode for an inline MCP connection the workspace does not yet configure, it shall describe configuring a connection and report the settings entry and native realization it would apply with a previewed outcome and shall not change settings, native MCP configuration, or any other workspace state.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/mcps/add/preview-is-pure`.

- [`cli/mcps/add/records-and-realizes-inline-configuration`](records-and-realizes-inline-configuration.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
