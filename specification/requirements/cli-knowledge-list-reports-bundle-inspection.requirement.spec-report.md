---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/list/reports-bundle-inspection.requirement.spec.md#knowledge-inventory-counts-every-inspected-document-from-current-source"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Knowledge inventory counts every inspected document from current source

## Statement

When inspecting Knowledge bundles with show --all, AXM shall count every inspected document in the bundle, including its reserved index, and shall re-inspect current source on each invocation so concept and diagnostic counts follow repairs.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/list/reports-bundle-inspection`.

- [`packages/core/workspace-features/src/inspection/inventory-document.ts`](<../../packages/core/workspace-features/src/inspection/inventory-document.ts>)

- [`apps/cli-e2e/src/knowledge.e2e.test.ts`](<../../apps/cli-e2e/src/knowledge.e2e.test.ts>)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in reports-bundle-inspection.test.ts](<../../packages/core/workspace-features/src/inspection/knowledge/reports-bundle-inspection.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/list/reports-bundle-inspection.requirement.spec.md#knowledge-inventory-counts-every-inspected-document-from-current-source>)
