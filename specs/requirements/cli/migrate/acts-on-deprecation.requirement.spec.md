---
type: requirement-spec
id: cli_migrate_acts-on-deprecation
verification:
  - name: "Platform checks in migrate-deprecated.migration.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/migrate-deprecated.migration.test.ts
---

# Migrate replaces or removes a deprecated installed extension

## Statement

Migration shall plan selected Registry replacements and removals together, automatically replace only enabled superseded sources with available same-type or cross-type successors and remove obsolete sources, leave manual choices and Pack-owned members unchanged in automatic batches, and refuse those targets individually.

When the available successor already has an independent, enabled, usable installation from the same Registry, migration shall preserve that installation and recommend removing only the superseded source. The same batch shall not remove a successor it relies on.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/migrate/acts-on-deprecation`.

## Evidence

Platform checks using example, decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
