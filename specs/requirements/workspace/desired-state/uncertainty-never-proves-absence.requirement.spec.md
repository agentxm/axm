---
type: requirement-spec
id: workspace_desired-state_uncertainty-never-proves-absence
verification:
  - name: "Memory checks in uncertainty-never-proves-absence.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/workspace-state/workspace/uncertainty-never-proves-absence.test.ts
---

# Unknown Pack membership never proves an extension absent

## Statement

When a configured authored Pack's document is absent, unreadable, malformed, or schema-invalid, or an acquired Pack has no matching accepted resolution, the desired state shall record that Pack's membership or routes as unresolved with its distinct reason and shall answer every question about the absence of an extension that Pack could route, including whether an accepted row is reached, as unknown rather than not reached, naming only the Packs that could route it, while an acquired Pack's matching accepted dependency declaration remains authoritative regardless of installed content, and a valid empty declaration, disabled Pack, identity collision, and constraint conflict shall each prove exactly what they declare.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/desired-state/uncertainty-never-proves-absence`.

- [`workspace-inventory/leftover-follows-desired-state-reachability`](../../workspace-inventory/leftover-follows-desired-state-reachability.requirement.spec.md)

- [`workspace/desired-state/effective-constraint-has-one-owner`](effective-constraint-has-one-owner.requirement.spec.md)

- [`cli/pack-member-configuration-does-not-create-acquisition-intent`](../../cli/pack-member-configuration-does-not-create-acquisition-intent.requirement.spec.md)

## Evidence

Memory checks using example, decision-table (per-change).
