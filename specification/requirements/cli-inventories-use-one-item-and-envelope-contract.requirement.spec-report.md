---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/inventories/use-one-item-and-envelope-contract.requirement.spec.md#extension-inventories-share-item-identity-source-and-management-fields"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Extension inventories share item identity, source, and management fields

## Statement

Root and typed extension inventories shall share a schema-backed item core identifying type, local name, scope, optional fully qualified identity and version, flat management, installation, activation, structured source, distinct logical agent identities for each of the configured and observed associations irrespective of discovery multiplicity, and explicit inspection state with detailed findings only when requested, and an envelope with filter, selected and total counts, and management counts, while retaining type-specific facts and omitting superseded identity, classification, source-type, and internal-origin fields.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/inventories/use-one-item-and-envelope-contract`.

## Evidence

Platform checks using decision-table, contract (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

A Skill installed from a controlled Registry is visible through overlapping native discovery routes. Root and typed list and show must agree on distinct agents even after the Registry is removed.

## Verification

- [Acceptance platform checks in inventories-use-one-item-and-envelope-contract.test.ts](<../../packages/core/workspace-features/src/inspection/inventories-use-one-item-and-envelope-contract.test.ts>)
- [Additional process checks in logical-agent-inventory.e2e.test.ts](<../../apps/cli-e2e/src/logical-agent-inventory.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/inventories/use-one-item-and-envelope-contract.requirement.spec.md#extension-inventories-share-item-identity-source-and-management-fields>)
