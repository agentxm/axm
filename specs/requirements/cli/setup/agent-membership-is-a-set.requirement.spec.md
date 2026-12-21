---
type: requirement-spec
id: cli_setup_agent-membership-is-a-set
verification:
  - name: "Platform checks in agent-membership-is-a-set.test.ts"
    source: ../../../../packages/core/workspace-features/src/configuration/setup/agent-membership-is-a-set.test.ts
---

# Initialization treats coding-agent membership as a set

## Statement

When axm init resolves coding-agent membership, it shall offer each configurable agent exactly once however many configuration, detection, or suggestion sources name that agent, and shall record the resolved membership as a set, so overlapping evidence or a repeated request never yields a duplicated agent or an unwritable workspace.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/agent-membership-is-a-set`.

- [`packages/core/workspace-features/src/configuration/setup/agent-selection.ts`](../../../../packages/core/workspace-features/src/configuration/setup/agent-selection.ts)

## Evidence

Platform checks using example (per-change).

Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.
