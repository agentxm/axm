---
type: requirement-spec
id: cli_install_reinstall-is-idempotent
verification:
  - name: "Platform checks in reinstall-is-idempotent.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/install/reinstall-is-idempotent.test.ts
---

# Repeat installs reuse accepted content and preserve conflicting copies

## Statement

At the same accepted constraint, a repeated install of a direct extension or Pack member shall report proven satisfaction as unchanged and unresolved materialization as unknown in preview, leave a satisfied installation unchanged, restore a wholly absent package only from the accepted snapshot, and refuse to replace a present partial or modified copy without altering the affected workspace state.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/reinstall-is-idempotent`.

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
