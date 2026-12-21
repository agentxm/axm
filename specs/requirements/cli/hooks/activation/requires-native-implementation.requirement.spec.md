---
type: requirement-spec
id: cli_hooks_activation_requires-native-implementation
verification:
  - name: "Platform checks in hooks-require-native-implementation.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/activation/hooks-require-native-implementation.test.ts
---

# Hook activation requires native semantics without instruction fallback

## Statement

When enabling a Hook, AXM shall require a supported native implementation for every configured target and shall block unavailable implementations without rewriting instructions or creating advisory fallback regions. A supported activation shall use native settings and leave instruction content unchanged.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A hook can run executable content during other work. Selection, execution and failure need clear boundaries.

### Origin

Established as `cli/hooks/activation/requires-native-implementation`.

## Evidence

Platform checks using example, decision-table (per-change).

Activation over real workspace files observes the only allowed Hook activation mechanism.
