---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/sync/invalid-selectors-name-the-fqn-shape.requirement.spec.md#sync-distinguishes-malformed-selectors-from-absent-extensions"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sync distinguishes malformed selectors from absent extensions

## Statement

Sync shall reject a malformed target with a validation diagnostic naming @owner/type/name and suggesting axm list, without changing workspace state. A valid fully qualified name absent from desired state shall remain not_found.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/invalid-selectors-name-the-fqn-shape`.

## Evidence

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Platform checks in invalid-selectors-name-the-fqn-shape.test.ts](<../../packages/core/workspace-features/src/sync/invalid-selectors-name-the-fqn-shape.test.ts>)

---

[View source](<../../specs/requirements/cli/sync/invalid-selectors-name-the-fqn-shape.requirement.spec.md#sync-distinguishes-malformed-selectors-from-absent-extensions>)
