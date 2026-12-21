---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/packs/unpack/refuses-incomplete-membership.requirement.spec.md#unpack-refuses-missing-packs-and-members-without-usable-resolutions"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unpack refuses missing packs and members without usable resolutions

## Statement

When a requested pack is absent or its membership and accepted member identities cannot be established, AXM shall refuse unpacking without changing workspace declarations, installed content, or accepted resolutions.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/unpack/refuses-incomplete-membership`.

## Evidence

Platform checks using example, decision-table (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in unpack-refuses-incomplete-membership.test.ts](<../../packages/core/workspace-features/src/lifecycle/unpack/unpack-refuses-incomplete-membership.test.ts>)

---

[View source](<../../specs/requirements/cli/packs/unpack/refuses-incomplete-membership.requirement.spec.md#unpack-refuses-missing-packs-and-members-without-usable-resolutions>)
