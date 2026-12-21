---
type: requirement-spec
id: cli_show_bounds-path-ownership
verification:
  - name: "Acceptance platform checks in local-inspection-bounds-path-ownership.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/show/local-inspection-bounds-path-ownership.test.ts
  - name: "Additional process checks in typed-workspace-paths.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/typed-workspace-paths.e2e.test.ts
  - name: "Additional process checks in workspace-hook-observations.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts
  - name: "Additional process checks in workspace-mcp-observations.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts
---

# Path inspection keeps package boundaries and unowned content explicit

## Statement

AXM shall resolve contained local paths only through established package or native ownership boundaries, preserve their lexical and resolved addresses, and report existing unowned content without assigning it an editable package owner.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/show/bounds-path-ownership`.

## Evidence

Platform checks using example (per-change).

Production workspace queries inspect native paths and an escaping symlink in an isolated filesystem fixture.

Typed inspection subprocesses resolve the actual authored manifest and an absent sibling in the selected workspace; ordinary check output records the selected assessment, strict policy, and path evidence.

The installed CLI selects and executes one named fixture with consumer values, preserves the authored body during configuration, and resolves its exact package path in show and check.

Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.
