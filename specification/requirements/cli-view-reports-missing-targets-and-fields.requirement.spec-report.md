---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/view/reports-missing-targets-and-fields.requirement.spec.md#view-reports-missing-metadata-without-a-success-result"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# View reports missing metadata without a success result

## Statement

When an extension or requested metadata field is unavailable, AXM shall report the missing target or field without emitting a successful metadata result.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/reports-missing-targets-and-fields`.

- `apps/cli/src/root/view/handler.test.ts`

- [`packages/core/workspace-features/src/inspection/view/view-extension.ts`](<../../packages/core/workspace-features/src/inspection/view/view-extension.ts>)

## Evidence

Platform checks using example (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.

## Verification

- [Platform checks in reports-missing-targets-and-fields.test.ts](<../../packages/core/workspace-features/src/inspection/view/reports-missing-targets-and-fields.test.ts>)

---

[View source](<../../specs/requirements/cli/view/reports-missing-targets-and-fields.requirement.spec.md#view-reports-missing-metadata-without-a-success-result>)
