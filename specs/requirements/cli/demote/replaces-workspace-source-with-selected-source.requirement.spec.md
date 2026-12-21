---
type: requirement-spec
id: cli_demote_replaces-workspace-source-with-selected-source
verification:
  - name: "Platform checks in replaces-workspace-source-with-selected-source.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/demote/replaces-workspace-source-with-selected-source.test.ts
---

# Demote returns an authored extension to the selected external source

## Statement

When a person demotes a workspace-authored extension to a valid external source, AXM shall replace workspace source authority with that source and its content, selecting within the effective constraint the replacement's range and every Pack that requires the extension intersect, while preserving the configured activation state and reporting any release-age exception that admits the replacement, and shall refuse a workspace replacement source, a target that is not workspace authored, or a replacement whose effective constraint admits no version.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

Pack and MCP transitions use registry sources and the other types use local sources; additional registry and Git acquisition behavior is verified by its owning source requirements.

## Supports

- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/demote/replaces-workspace-source-with-selected-source`.

- `apps/cli/src/root/demote/command.test.ts`

## Evidence

Platform checks using example, decision-table (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
