---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/check/local-materialization-does-not-acquire.requirement.spec.md#local-materialization-assessment-does-not-acquire-missing-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local materialization assessment does not acquire missing content

## Statement

Local materialization assessment shall retain unavailable selected source evidence as unassessed without fetching content or applying planned changes, and a subsequent invocation shall observe newly available local content.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/local-materialization-does-not-acquire`.

## Evidence

Platform checks using example (per-change).

Production planning reads a native temporary workspace; independent file snapshots establish preservation and a source-provider guard refuses acquisition. This does not establish whole-process network silence.

## Verification

- [Platform checks in local-materialization-does-not-acquire.test.ts](<../../packages/core/workspace-features/src/sync/local-materialization-does-not-acquire.test.ts>)

---

[View source](<../../specs/requirements/cli/check/local-materialization-does-not-acquire.requirement.spec.md#local-materialization-assessment-does-not-acquire-missing-content>)
