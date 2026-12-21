---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/packs/acquired-manifest-matches-selected-declaration.requirement.spec.md#acquired-pack-content-must-match-its-selected-dependency-declaration"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Acquired Pack content must match its selected dependency declaration

## Statement

Before publishing acquired Pack content, AXM shall decode its staged manifest and require its owner, name, version, and dependencies to match the selected declaration, preserving existing canonical content when validation fails.

## Applies to

**Targets:** [Extension Kinds](<../components/extension-kinds/extension-kinds.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `packs/acquired-manifest-matches-selected-declaration`.

- [`workspace/desired-state/uncertainty-never-proves-absence`](<workspace-desired-state-uncertainty-never-proves-absence.requirement.spec-report.md>)

## Evidence

Platform checks using decision-table, example (per-change).

Temporary fetched and canonical directories establish that invalid acquired bytes never replace the existing canonical package and that valid bytes produce the complete accepted declaration.

## Verification

- [Platform checks in acquired-manifest-matches-selected-declaration.test.ts](<../../packages/core/extension-kinds/src/packs/acquired-manifest-matches-selected-declaration.test.ts>)

---

[View source](<../../specs/requirements/packs/acquired-manifest-matches-selected-declaration.requirement.spec.md#acquired-pack-content-must-match-its-selected-dependency-declaration>)
