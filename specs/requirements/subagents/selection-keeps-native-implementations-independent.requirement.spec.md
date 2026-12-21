---
type: requirement-spec
id: subagents_selection-keeps-native-implementations-independent
verification:
  - name: "Memory checks in subagent-selection.test.ts"
    source: ../../../packages/core/extension-content/src/content/subagent-selection.test.ts
---

# Subagent selection composes only explicit customization and keeps native definitions complete

## Statement

AXM shall select a target's complete native implementation without merging the portable core, otherwise apply only its explicit instruction append or replacement and native configuration to the core, report unsupported when neither exists, and identify only the selected implementation's compile-time dependencies.

## Applies to

**Targets:** [Extension Content](../../../packages/core/extension-content/specs/extension-content.component.spec.md)

## Supports

- [Agent interoperability](../../axm.system.spec.md#agent-interoperability)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `subagents/selection-keeps-native-implementations-independent`.

## Evidence

Memory checks using example (per-change).
