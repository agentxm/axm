---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/setup/agent-membership-is-a-set.requirement.spec.md#initialization-treats-coding-agent-membership-as-a-set"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Initialization treats coding-agent membership as a set

## Statement

When axm init resolves coding-agent membership, it shall offer each configurable agent exactly once however many configuration, detection, or suggestion sources name that agent, and shall record the resolved membership as a set, so overlapping evidence or a repeated request never yields a duplicated agent or an unwritable workspace.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/agent-membership-is-a-set`.

- [`packages/core/workspace-features/src/configuration/setup/agent-selection.ts`](<../../packages/core/workspace-features/src/configuration/setup/agent-selection.ts>)

## Evidence

Platform checks using example (per-change).

Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.

## Verification

- [Platform checks in agent-membership-is-a-set.test.ts](<../../packages/core/workspace-features/src/configuration/setup/agent-membership-is-a-set.test.ts>)

---

[View source](<../../specs/requirements/cli/setup/agent-membership-is-a-set.requirement.spec.md#initialization-treats-coding-agent-membership-as-a-set>)
