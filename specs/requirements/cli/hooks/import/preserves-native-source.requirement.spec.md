---
type: requirement-spec
id: cli_hooks_import_preserves-native-source
verification:
  - name: "Platform checks in hooks-preserve-native-source.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/import/hooks-preserve-native-source.test.ts
---

# Native Hook import preserves its source and creates an inactive extension

## Statement

Importing a supported native command bundle shall preserve original registrations and declared resource bytes without executing them, create an inactive authored Hook with native protocol and source provenance, and report the duplicate-execution risk of enabling it. Unsupported commands and escaping resources shall be refused before the authored Hook is created.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)

## Rationale

A hook can run executable content during other work. Selection, execution and failure need clear boundaries.

### Origin

Established as `cli/hooks/import/preserves-native-source`.

## Evidence

Platform checks using example, decision-table (per-change).

The production import use case runs against a temporary project directory; byte snapshots distinguish source preservation, pure preview, and create-only inactive authorship.
