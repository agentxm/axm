---
type: requirement-spec
id: cli_list_classifies-unexplained-content
verification:
  - name: "Platform checks in classifies-unexplained-content.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/extension-list/classifies-unexplained-content.test.ts
---

# List classifies content desired state does not explain

## Statement

When listing extensions, AXM shall classify each detected extension that desired state does not explain as leftover when accepted metadata proves it is installed in the install root and is not configured, undeclared when it is authored in its standard authoring folder and is not declared, or unmanaged when it is native agent content, and update and deprecation assessments shall report leftover and undeclared extensions as not applicable.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/classifies-unexplained-content`.

- [`cli/list/reports-the-cross-type-inventory`](reports-the-cross-type-inventory.requirement.spec.md)

- [`packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`](../../../../packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts)

- [`packages/core/workspace-kernel/src/workspace-state/observed/extensions/inventory.ts`](../../../../packages/core/workspace-kernel/src/workspace-state/observed/extensions/inventory.ts)

## Evidence

Platform checks using example (per-change).

Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
