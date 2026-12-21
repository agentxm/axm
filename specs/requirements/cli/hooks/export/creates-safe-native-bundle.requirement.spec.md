---
type: requirement-spec
id: cli_hooks_export_creates-safe-native-bundle
verification:
  - name: "Platform checks in exports-self-contained-native-bundles.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/hooks/exports-self-contained-native-bundles.test.ts
---

# Native Hook export preserves a self-contained implementation without private configuration

## Statement

Export shall create a new native bundle using the projection serializer for an explicitly selected implementation, preserve declared runtime resources and package provenance, and omit AXM ownership and consumer state. It shall refuse configuration-dependent commands, absolute workstation arguments, unsafe or occupied destinations, and content changed after preparation.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

The exported commands run with the bundle root as their working directory; export does not activate them in a native host.

## Supports

- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)
- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)

## Rationale

A hook can run executable content during other work. Selection, execution and failure need clear boundaries.

### Origin

Established as `cli/hooks/export/creates-safe-native-bundle`.

## Evidence

Platform checks using example, decision-table (per-change).

The production exporter and native importer run on an isolated filesystem, observing source bytes, exported protocol fields, destination collisions and unchanged preview state.
