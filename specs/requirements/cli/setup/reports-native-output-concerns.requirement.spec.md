---
type: requirement-spec
id: cli_setup_reports-native-output-concerns
verification:
  - name: "Platform checks in reports-native-output-concerns.test.ts"
    source: ../../../../packages/core/workspace-features/src/configuration/setup/reports-native-output-concerns.test.ts
---

# Initialization discloses relevant native leftovers before approval and preserves user links

## Statement

Initialization shall report broken native links and same-name user collisions relevant to its proposed outputs before approval using lint's classifications, re-observe on apply, and preserve unowned links and their targets.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/reports-native-output-concerns`.

- [`cli/lint/reports-broken-native-output-links`](../lint/reports-broken-native-output-links.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production setup observes real temporary project and user directories before and after preview and apply; the bundled skill install remains the application's separate boundary.
