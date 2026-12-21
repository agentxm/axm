---
type: requirement-spec
id: cli_knowledge_list_reports-bundle-inspection
verification:
  - name: "Platform checks in reports-bundle-inspection.test.ts"
    source: ../../../../../packages/core/workspace-features/src/inspection/knowledge/reports-bundle-inspection.test.ts
---

# Knowledge inventory counts every inspected document from current source

## Statement

When inspecting Knowledge bundles with show --all, AXM shall count every inspected document in the bundle, including its reserved index, and shall re-inspect current source on each invocation so concept and diagnostic counts follow repairs.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Knowledge access](../../../../axm.system.spec.md#knowledge-access)
- [Machine automation](../../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/list/reports-bundle-inspection`.

- [`packages/core/workspace-features/src/inspection/inventory-document.ts`](../../../../../packages/core/workspace-features/src/inspection/inventory-document.ts)

- [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../../../../../apps/cli-e2e/src/knowledge.e2e.test.ts)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
