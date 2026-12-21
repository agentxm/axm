---
type: requirement-spec
id: subagents_extensions-declare-explicit-implementations
verification:
  - name: "Memory checks in explicit-implementations.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/subagents/explicit-implementations.test.ts
---

# Subagent extensions declare a portable core or complete native implementations

## Statement

A subagent extension shall declare a described portable core or at least one complete native implementation, permit customization only with a core, identify implementations by canonical agent identity, and reject obsolete fallback and override contracts, reserved customization fields, and unsafe compile-time source paths.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Agent interoperability](../../axm.system.spec.md#agent-interoperability)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `subagents/extensions-declare-explicit-implementations`.

- Supersedes `subagents/packages-declare-explicit-implementations`.

## Evidence

Memory checks using decision-table, example (per-change).
