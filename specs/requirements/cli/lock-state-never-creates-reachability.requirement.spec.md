---
type: requirement-spec
id: cli_lock-state-never-creates-reachability
verification:
  - name: "Platform checks in lock-state-never-creates-reachability.test.ts"
    source: ../../../packages/core/workspace-features/src/lifecycle/uninstall/lock-state-never-creates-reachability.test.ts
---

# A lockfile row alone never makes an extension desired or retained

## Statement

An accepted-resolution row in the lockfile that no settings entry desires shall not cause the workspace to acquire, realize, or report that extension or pack as present: sync shall retire such a row, including one a workspace-authored declaration of the same name shadows, without touching the authored content and with no further change on a second sync, while a row an unresolved Pack could still route is never read as unreached and the unresolved Pack is reported rather than any clean result.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/lock-state-never-creates-reachability`.

- `packages/core/workspace-features/src/sync/lock-only-rows-are-never-acquired.test.ts`

## Evidence

Platform checks using decision-table, contract (per-change).

Reachability is decided where desired state is read: the settings entries and the accepted resolutions are both on disk, and the records built from them are what every command downstream consults.
