---
type: requirement-spec
id: packs_acquired-manifest-matches-selected-declaration
verification:
  - name: "Platform checks in acquired-manifest-matches-selected-declaration.test.ts"
    source: ../../../packages/core/extension-kinds/src/packs/acquired-manifest-matches-selected-declaration.test.ts
---

# Acquired Pack content must match its selected dependency declaration

## Statement

Before publishing acquired Pack content, AXM shall decode its staged manifest and require its owner, name, version, and dependencies to match the selected declaration, preserving existing canonical content when validation fails.

## Applies to

**Targets:** [Extension Kinds](../../../packages/core/extension-kinds/specs/extension-kinds.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `packs/acquired-manifest-matches-selected-declaration`.

- [`workspace/desired-state/uncertainty-never-proves-absence`](../workspace/desired-state/uncertainty-never-proves-absence.requirement.spec.md)

## Evidence

Platform checks using decision-table, example (per-change).

Temporary fetched and canonical directories establish that invalid acquired bytes never replace the existing canonical package and that valid bytes produce the complete accepted declaration.
