---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/view/reads-the-selected-registry.requirement.spec.md#view-retrieves-metadata-from-the-selected-registry"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# View retrieves metadata from the selected Registry

## Statement

When viewing an extension, AXM shall retrieve its metadata from the explicitly named Registry or the configured default Registry when no name is supplied.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/reads-the-selected-registry`.

- `apps/cli/src/root/view/handler.test.ts`

- [`packages/core/workspace-features/src/inspection/view/view-extension.ts`](<../../packages/core/workspace-features/src/inspection/view/view-extension.ts>)

## Evidence

Platform checks using example (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.

## Verification

- [Platform checks in reads-the-selected-registry.test.ts](<../../packages/core/workspace-features/src/inspection/view/reads-the-selected-registry.test.ts>)

---

[View source](<../../specs/requirements/cli/view/reads-the-selected-registry.requirement.spec.md#view-retrieves-metadata-from-the-selected-registry>)
