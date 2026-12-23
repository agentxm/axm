---
type: requirement-spec
id: cli_check_includes-required-contributors
verification:
  - name: "Memory checks in includes-required-contributors.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/check/includes-required-contributors.test.ts
---

# Selected checks include their required contributors

## Statement

A selected local check shall include declared pack members and contributors connected through shared semantic output or a shared extension, preserve their inclusion reasons, retain incomplete membership evidence, and exclude unrelated subjects.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/includes-required-contributors`.

## Evidence

Memory checks using example (per-change).

Scope expansion consumes authoritative graph and contributor observations; native ownership resolution and discovery completeness require separate platform evidence.
