---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/desired-state/uncertainty-never-proves-absence.requirement.spec.md#unknown-pack-membership-never-proves-an-extension-absent"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unknown Pack membership never proves an extension absent

## Statement

When a configured authored Pack's document is absent, unreadable, malformed, or schema-invalid, or an acquired Pack has no matching accepted resolution, the desired state shall record that Pack's membership or routes as unresolved with its distinct reason and shall answer every question about the absence of an extension that Pack could route, including whether an accepted row is reached, as unknown rather than not reached, naming only the Packs that could route it, while an acquired Pack's matching accepted dependency declaration remains authoritative regardless of installed content, and a valid empty declaration, disabled Pack, identity collision, and constraint conflict shall each prove exactly what they declare.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/desired-state/uncertainty-never-proves-absence`.

- [`workspace-inventory/leftover-follows-desired-state-reachability`](<workspace-inventory-leftover-follows-desired-state-reachability.requirement.spec-report.md>)

- [`workspace/desired-state/effective-constraint-has-one-owner`](<workspace-desired-state-effective-constraint-has-one-owner.requirement.spec-report.md>)

- [`cli/pack-member-configuration-does-not-create-acquisition-intent`](<cli-pack-member-configuration-does-not-create-acquisition-intent.requirement.spec-report.md>)

## Evidence

Memory checks using example, decision-table (per-change).

## Verification

- [Memory checks in uncertainty-never-proves-absence.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/workspace/uncertainty-never-proves-absence.test.ts>)

---

[View source](<../../specs/requirements/workspace/desired-state/uncertainty-never-proves-absence.requirement.spec.md#unknown-pack-membership-never-proves-an-extension-absent>)
