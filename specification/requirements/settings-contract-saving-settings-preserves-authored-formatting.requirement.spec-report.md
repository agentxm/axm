---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/settings-contract/saving-settings-preserves-authored-formatting.requirement.spec.md#saving-settings-preserves-authored-formatting-ordering-and-unrecognized-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Saving settings preserves authored formatting, ordering, and unrecognized content

## Statement

When the product saves settings back to axm.json, it shall preserve the authored indentation, key order, and unrecognized content, and rewriting unchanged settings shall leave the file byte-identical.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `settings-contract/saving-settings-preserves-authored-formatting`.

## Evidence

Platform checks using golden-output, example (per-change).

Production settings persistence reads and rewrites a native settings document; exact authored bytes establish formatting and unrelated-content preservation.

## Verification

- [Platform checks in saving-settings-preserves-authored-formatting.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/desired/settings/saving-settings-preserves-authored-formatting.test.ts>)

---

[View source](<../../specs/requirements/settings-contract/saving-settings-preserves-authored-formatting.requirement.spec.md#saving-settings-preserves-authored-formatting-ordering-and-unrecognized-content>)
