---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/view/reports-deprecation-and-replacement-availability.requirement.spec.md#view-reports-deprecation-and-replacement-availability"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# View reports deprecation and replacement availability

## Statement

When viewing a deprecated extension, AXM shall report its reason and guidance while identifying an unavailable replacement without inventing a replacement identity.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/reports-deprecation-and-replacement-availability`.

- `apps/cli/src/root/view/handler.test.ts`

- [`packages/core/workspace-features/src/inspection/view/view-extension.ts`](<../../packages/core/workspace-features/src/inspection/view/view-extension.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in reports-deprecation-and-replacement-availability.test.ts](<../../packages/core/workspace-features/src/inspection/view/reports-deprecation-and-replacement-availability.test.ts>)

---

[View source](<../../specs/requirements/cli/view/reports-deprecation-and-replacement-availability.requirement.spec.md#view-reports-deprecation-and-replacement-availability>)
