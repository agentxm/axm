---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/invalid-ownership-markers-block-reconciliation.requirement.spec.md#malformed-region-fences-block-reconciliation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Malformed region fences block reconciliation

## Statement

When the planned instruction file carries duplicate, nested, interleaved or unpaired fences of a region AXM writes, reconciliation shall report a blocked outcome and shall not alter any file. A fence whose name is outside AXM's region vocabulary shall not block reconciliation and shall be left untouched.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/invalid-ownership-markers-block-reconciliation`.

- [`cli/projection-currency-follows-state-authority`](<cli-projection-currency-follows-state-authority.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

The statement does not carry the lint half of the rule — that a workspace lint run reports malformed fences as `workspace/projection-ownership-valid` and leaves the document untouched. A reconciliation specification cannot witness a peer feature's finding, and no ordinary test in `@agentxm/workspace-features/linting` exercises that rule against malformed fences yet; the rule's identity and severity are meanwhile owned by cli/lint/catalog-is-complete and lint's no-mutation obligation by cli/lint/reports-facts-without-mutation. To close this gap, `@agentxm/workspace-features/linting` carries an ordinary test that runs the real workspace lint over a document with malformed region fences and asserts the `workspace/projection-ownership-valid` finding with the document unchanged.

## Verification

- [Platform checks in invalid-ownership-markers-block-reconciliation.test.ts](<../../packages/core/workspace-features/src/sync/invalid-ownership-markers-block-reconciliation.test.ts>)

---

[View source](<../../specs/requirements/cli/invalid-ownership-markers-block-reconciliation.requirement.spec.md#malformed-region-fences-block-reconciliation>)
