---
type: requirement-spec
id: cli_install_preserves-unrelated-and-unowned-state
verification:
  - name: "Platform checks in preserves-unrelated-and-unowned-state.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/install/preserves-unrelated-and-unowned-state.test.ts
---

# Install leaves unrelated configuration and unowned content untouched

## Statement

When an extension is installed, the install shall leave hand-authored content in agent directories and unrelated project files byte-for-byte intact and shall preserve every unrelated setting while adding the new declaration.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Less unapproved change](../../../jobs/govern.job.spec.md#less-unapproved-change)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/preserves-unrelated-and-unowned-state`.

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
