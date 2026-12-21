---
type: requirement-spec
id: cli_list_reports-incomplete-assessment
verification:
  - name: "Platform checks in reports-incomplete-assessment.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/extension-list/reports-incomplete-assessment.test.ts
---

# List reports incomplete Registry assessment

## Statement

When requested Registry assessment cannot obtain current metadata or requires archive contents to establish compatibility, AXM shall retain the affected installation with an unknown assessment and its reason, count it as unknown in coverage, and preserve independently assessed results without presenting unavailable evidence as current or active. Coverage shall partition applicable subjects into checked and unknown; inline configuration has no external release and is not applicable. Filter summaries shall count confirmed matches separately from unknown results.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/reports-incomplete-assessment`.

- `apps/cli/src/root/list/command.test.ts`

- [`packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`](../../../../packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts)
- Supersedes `cli/list/fails-when-registry-assessment-fails`.

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
