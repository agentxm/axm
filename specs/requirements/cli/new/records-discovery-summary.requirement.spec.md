---
type: requirement-spec
id: cli_new_records-discovery-summary
verification:
  - name: "Platform checks in records-discovery-summary.test.ts"
    source: ../../../../packages/core/workspace-features/src/authoring/create/records-discovery-summary.test.ts
---

# Every extension type records an optional discovery summary

## Statement

Every type-specific new command shall accept one optional --description listing and search summary and record it in the authored manifest. Skills shall also record it in SKILL.md frontmatter. Omission shall preserve each type's existing scaffold description or absence.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/new/records-discovery-summary`.

## Evidence

Platform checks using decision-table (per-change).

Production authoring reads and changes a native temporary workspace; file snapshots observe source preservation, declarations and realized outputs.
