---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/view/reports-archival-and-effective-lifecycle-state.requirement.spec.md#view-reports-archival-and-the-effective-lifecycle-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# View reports archival and the effective lifecycle state

## Statement

When viewing an archived extension, AXM shall report its archival timestamp and optional message, retain independent deprecation guidance, and identify archived as the effective lifecycle state in human and machine-readable data.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/reports-archival-and-effective-lifecycle-state`.

- [`apps/cli/src/root/view/view.ts`](<../../apps/cli/src/root/view/view.ts>)

- [`packages/core/workspace-features/src/inspection/view/view-extension.ts`](<../../packages/core/workspace-features/src/inspection/view/view-extension.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in reports-archival-and-effective-lifecycle-state.test.ts](<../../packages/core/workspace-features/src/inspection/view/reports-archival-and-effective-lifecycle-state.test.ts>)

---

[View source](<../../specs/requirements/cli/view/reports-archival-and-effective-lifecycle-state.requirement.spec.md#view-reports-archival-and-the-effective-lifecycle-state>)
