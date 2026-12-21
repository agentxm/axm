---
type: requirement-spec
id: cli_mcps_import_preview-is-pure
verification:
  - name: "Platform checks in preview-is-pure.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/import/preview-is-pure.test.ts
---

# MCP import conversion preview describes the change without changing workspace state

## Statement

When mcps import previews conversion of a native server into an authored extension, whether or not it would enable the extension, it shall describe the extension, settings declaration, and native file changes without writing any workspace state or requesting confirmation.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/mcps/import/preview-is-pure`.

- [`cli/mcps/import/creates-authored-extension-from-native-server`](creates-authored-extension-from-native-server.requirement.spec.md)

## Evidence

Platform checks using example, decision-table (per-change).

Production authoring reads and changes a native temporary workspace; file snapshots observe source preservation, declarations and realized outputs.
