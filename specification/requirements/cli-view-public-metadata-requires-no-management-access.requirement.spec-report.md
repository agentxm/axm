---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/view/public-metadata-requires-no-management-access.requirement.spec.md#public-metadata-can-be-viewed-without-management-access"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Public metadata can be viewed without management access

## Statement

When viewing public extension metadata through the default Registry, AXM shall complete the read without a workspace, credentials, or a protected visibility-management request.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/public-metadata-requires-no-management-access`.

- `apps/cli/src/root/view/handler.test.ts`

- [`packages/core/workspace-features/src/inspection/view/view-extension.ts`](<../../packages/core/workspace-features/src/inspection/view/view-extension.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in public-metadata-requires-no-management-access.test.ts](<../../packages/core/workspace-features/src/inspection/view/public-metadata-requires-no-management-access.test.ts>)

---

[View source](<../../specs/requirements/cli/view/public-metadata-requires-no-management-access.requirement.spec.md#public-metadata-can-be-viewed-without-management-access>)
