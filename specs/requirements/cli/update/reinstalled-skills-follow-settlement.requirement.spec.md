---
type: requirement-spec
id: cli_update_reinstalled-skills-follow-settlement
verification:
  - name: "Platform checks in reinstalled-skills-follow-settlement.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/update/reinstalled-skills-follow-settlement.test.ts
---

# Reinstall observations follow committed fresh skill acquisitions

## Statement

An update with --reinstall shall expose one neutral observation marked as reinstall for each freshly reacquired skill only after committed settlement with usable native output; preview, unchanged reapplication, rollback, and interruption shall expose none.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/reinstalled-skills-follow-settlement`.

- [`cli/install/installed-skills-follow-settlement`](../install/installed-skills-follow-settlement.requirement.spec.md)

- [`cli/update/reinstall-reacquires-accepted-content`](reinstall-reacquires-accepted-content.requirement.spec.md)

## Evidence

Platform checks using example, decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
