---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/visibility/reconcile/applies-declared-repository-intent.requirement.spec.md#visibility-reconciliation-applies-repository-intent-at-the-observed-registry-revision"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Visibility reconciliation applies repository intent at the observed Registry revision

## Statement

The visibility reconcile command shall require project-scoped manifest or workspace visibility intent and established Registry visibility, submit the effective intent with its source fingerprint as repository authority conditional on the observed revision, and report only the acknowledged transition.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/visibility/reconcile/applies-declared-repository-intent`.

- [`apps/cli/src/root/visibility/handler.ts`](<../../apps/cli/src/root/visibility/handler.ts>)

- `AgentXM Registry API 0.1.0`

## Evidence

Platform checks using example, contract (per-change).

Production visibility reads authored manifests and settings from native temporary directories; the HTTP service port records Registry requests without a live service.

## Verification

- [Platform checks in reconcile-applies-declared-repository-intent.test.ts](<../../packages/core/workspace-features/src/publishing/visibility/reconcile-applies-declared-repository-intent.test.ts>)

---

[View source](<../../specs/requirements/cli/visibility/reconcile/applies-declared-repository-intent.requirement.spec.md#visibility-reconciliation-applies-repository-intent-at-the-observed-registry-revision>)
