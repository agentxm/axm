---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/show/bounds-path-ownership.requirement.spec.md#path-inspection-keeps-package-boundaries-and-unowned-content-explicit"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Path inspection keeps package boundaries and unowned content explicit

## Statement

AXM shall resolve contained local paths only through established package or native ownership boundaries, preserve their lexical and resolved addresses, and report existing unowned content without assigning it an editable package owner.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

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

## Verification

- [Acceptance platform checks in local-inspection-bounds-path-ownership.test.ts](<../../packages/core/workspace-features/src/inspection/show/local-inspection-bounds-path-ownership.test.ts>)
- [Additional process checks in typed-workspace-paths.e2e.test.ts](<../../apps/cli-e2e/src/typed-workspace-paths.e2e.test.ts>)
- [Additional process checks in workspace-hook-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts>)
- [Additional process checks in workspace-mcp-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/show/bounds-path-ownership.requirement.spec.md#path-inspection-keeps-package-boundaries-and-unowned-content-explicit>)
