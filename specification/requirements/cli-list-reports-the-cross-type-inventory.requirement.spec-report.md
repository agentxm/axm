---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/list/reports-the-cross-type-inventory.requirement.spec.md#list-reports-the-current-inventory-across-extension-types"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# List reports the current inventory across extension types

## Statement

When listing extensions, AXM shall report the current local inventory matching any requested agent filter across all extension types or the union of explicitly selected types without duplicates, including configured extensions that are disabled or missing. List items shall report management as direct for a direct declaration or pack for a member supplied only by packs, identify each distinct active pack that supplies the extension in either case, and count each item once under its management category. Pack items shall report the active member count across the full workspace independently of list filters, zero for dormant packs and null for unavailable membership.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/reports-the-cross-type-inventory`.

- `apps/cli/src/root/list/command.test.ts`

- [`packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`](<../../packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts>)

## Evidence

Platform checks using example (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.

## Verification

- [Platform checks in reports-the-cross-type-inventory.test.ts](<../../packages/core/workspace-features/src/inspection/extension-list/reports-the-cross-type-inventory.test.ts>)

---

[View source](<../../specs/requirements/cli/list/reports-the-cross-type-inventory.requirement.spec.md#list-reports-the-current-inventory-across-extension-types>)
