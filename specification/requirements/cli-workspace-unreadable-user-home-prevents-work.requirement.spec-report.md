---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/workspace/unreadable-user-home-prevents-work.requirement.spec.md#unreadable-user-home-configuration-blocks-workspace-work"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unreadable user-home configuration blocks workspace work

## Statement

When AXM's user-home configuration source cannot be read, workspace location and setup preparation shall return the configuration failure before inspecting or modifying workspace files, without falling back to a different user home.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/workspace/unreadable-user-home-prevents-work`.

## Evidence

Memory checks using decision-table, example (per-change).

## Verification

- [Memory checks in unreadable-user-home-prevents-work.test.ts](<../../packages/core/workspace-features/src/configuration/setup/unreadable-user-home-prevents-work.test.ts>)

---

[View source](<../../specs/requirements/cli/workspace/unreadable-user-home-prevents-work.requirement.spec.md#unreadable-user-home-configuration-blocks-workspace-work>)
