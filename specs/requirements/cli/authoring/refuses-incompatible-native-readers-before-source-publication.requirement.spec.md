---
type: requirement-spec
id: cli_authoring_refuses-incompatible-native-readers-before-source-publication
verification:
  - name: "Platform checks in refuses-incompatible-native-readers-before-source-publication.test.ts"
    source: ../../../../packages/core/workspace-features/src/authoring/refuses-incompatible-native-readers-before-source-publication.test.ts
---

# Authored content is preflighted against native co-readers before publication

## Statement

Before creating, forking, or adopting enabled Hook, Rule, or Knowledge content, AXM shall validate the complete proposed native projection against each configured applicable reader of its physical file and shall refuse incompatible projections without changing source content, canonical content, settings, or accepted resolutions.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/authoring/refuses-incompatible-native-readers-before-source-publication`.

- [`cli/install/preserves-unrelated-and-unowned-state`](../install/preserves-unrelated-and-unowned-state.requirement.spec.md)

## Evidence

Platform checks using decision-table (per-change).

Real staged packages and physical aliases expose whether validation precedes publication or source movement.
