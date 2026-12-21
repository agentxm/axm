---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/acknowledge-external-execution.requirement.spec.md#external-execution-changes-require-deliberate-acceptance"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# External execution changes require deliberate acceptance

## Statement

AXM shall require interactive acceptance or the invocation-scoped execution-change acknowledgment before applying a candidate that exposes new or changed external Hook or MCP execution, without letting generic preapproval, other overrides, or that acknowledgment bypass independent publisher consent or candidate freshness.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/acknowledge-external-execution`.

## Evidence

Platform checks using example (per-change).

The production candidate and transaction pipeline uses a temporary workspace and controlled confirmation port; this suite establishes acknowledgment and freshness enforcement, not kind-specific exposure classification.

The compiled CLI renders source-derived Hook changes, refuses unattended first exposure and missing-registration restoration without the dedicated acknowledgment, and applies the same transitions with it.

## Verification

- [Acceptance platform checks in acknowledges-execution-exposure.test.ts](<../../packages/core/workspace-kernel/src/planning/plan/acknowledges-execution-exposure.test.ts>)
- [Additional process checks in hooks-outcomes.e2e.test.ts](<../../apps/cli-e2e/src/hooks-outcomes.e2e.test.ts>)

---

[View source](<../../specs/requirements/workspace/acknowledge-external-execution.requirement.spec.md#external-execution-changes-require-deliberate-acceptance>)
