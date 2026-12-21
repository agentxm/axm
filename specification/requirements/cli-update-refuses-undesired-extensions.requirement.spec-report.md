---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/refuses-undesired-extensions.requirement.spec.md#update-is-blocked-for-an-extension-the-workspace-does-not-desire"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Update is blocked for an extension the workspace does not desire

## Statement

When an update names an extension the workspace does not desire, the update shall be blocked as an unmet precondition before any change and shall leave configuration, lock state, and acquired content untouched.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/refuses-undesired-extensions`.

- [`cli/update/advances-resolution-within-intent`](<cli-update-advances-resolution-within-intent.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

## Verification

- [Platform checks in refuses-undesired-extensions.test.ts](<../../packages/core/workspace-features/src/lifecycle/update/refuses-undesired-extensions.test.ts>)

---

[View source](<../../specs/requirements/cli/update/refuses-undesired-extensions.requirement.spec.md#update-is-blocked-for-an-extension-the-workspace-does-not-desire>)
