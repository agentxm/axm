---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/visibility/status/reports-repository-intent-and-registry-evaluation.requirement.spec.md#visibility-status-supplies-repository-intent-and-reports-the-registry-evaluation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Visibility status supplies repository intent and reports the Registry evaluation

## Statement

For a project-scoped visibility status request, AXM shall submit the manifest visibility intent when present, otherwise the workspace default when present, otherwise no intent, and report the selected extension's Registry evaluation through the AgentXM Registry API 0.1.0 contract.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/visibility/status/reports-repository-intent-and-registry-evaluation`.

- [`apps/cli/src/root/visibility/handler.ts`](<../../apps/cli/src/root/visibility/handler.ts>)

- [`packages/core/registry-protocol/src/unstable/publish/visibility.ts`](<../../packages/core/registry-protocol/src/unstable/publish/visibility.ts>)

## Evidence

Platform checks using decision-table, contract (per-change).

Production visibility reads authored manifests and settings from native temporary directories; the HTTP service port records Registry requests without a live service.

## Verification

- [Platform checks in status-reports-repository-intent-and-registry-evaluation.test.ts](<../../packages/core/workspace-features/src/publishing/visibility/status-reports-repository-intent-and-registry-evaluation.test.ts>)

---

[View source](<../../specs/requirements/cli/visibility/status/reports-repository-intent-and-registry-evaluation.requirement.spec.md#visibility-status-supplies-repository-intent-and-reports-the-registry-evaluation>)
