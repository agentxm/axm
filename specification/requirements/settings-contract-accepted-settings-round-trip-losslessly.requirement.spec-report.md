---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/settings-contract/accepted-settings-round-trip-losslessly.requirement.spec.md#an-accepted-settings-document-re-encodes-exactly-as-it-was-authored"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An accepted settings document re-encodes exactly as it was authored

## Statement

A settings document the product accepts shall re-encode to exactly the authored document, including entries in object form and content the product does not recognize.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `settings-contract/accepted-settings-round-trip-losslessly`.

- [`settings-contract/saving-settings-preserves-authored-formatting`](<settings-contract-saving-settings-preserves-authored-formatting.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in accepted-settings-round-trip-losslessly.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/desired/settings/accepted-settings-round-trip-losslessly.test.ts>)

---

[View source](<../../specs/requirements/settings-contract/accepted-settings-round-trip-losslessly.requirement.spec.md#an-accepted-settings-document-re-encodes-exactly-as-it-was-authored>)
