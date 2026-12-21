---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/packs/add/selects-members-without-ambiguity.requirement.spec.md#pack-add-selects-the-requested-members-without-confusing-shared-names"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Pack add selects the requested members without confusing shared names

## Statement

When adding dependencies to an authored pack, AXM shall resolve the configured pack by its local name or unique full identity, add only members selected by full identity or an unambiguous name or name pattern, and refuse ambiguous or unmatched selections without editing the pack.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/add/selects-members-without-ambiguity`.

- [`packages/core/workspace-features/src/authoring/pack-membership/configured-pack-selector.ts`](<../../packages/core/workspace-features/src/authoring/pack-membership/configured-pack-selector.ts>)

- [`packages/core/workspace-features/src/authoring/pack-membership/change-pack-membership.ts`](<../../packages/core/workspace-features/src/authoring/pack-membership/change-pack-membership.ts>)

## Evidence

Platform checks using example, decision-table (per-change).

Selection is decided by the membership use case over the workspace's own desired state; a real project directory shows both which dependencies the manifest gained and that a refused selection left every byte alone.

## Verification

- [Platform checks in add-to-pack-selects-members-without-ambiguity.test.ts](<../../packages/core/workspace-features/src/authoring/pack-membership/add-to-pack-selects-members-without-ambiguity.test.ts>)

---

[View source](<../../specs/requirements/cli/packs/add/selects-members-without-ambiguity.requirement.spec.md#pack-add-selects-the-requested-members-without-confusing-shared-names>)
