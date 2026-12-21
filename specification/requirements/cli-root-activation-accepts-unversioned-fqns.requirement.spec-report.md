---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/root-activation-accepts-unversioned-fqns.requirement.spec.md#root-activation-names-an-unversioned-extension-identity"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Root activation names an unversioned extension identity

## Statement

Root enable and disable shall accept an unversioned FQN for every installable extension type, route it through the same activation use case as the typed form, and reject other target grammar as usage before workspace work. A fully qualified target shall never change an extension with a different owner. Preview shall leave durable state unchanged.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/root-activation-accepts-unversioned-fqns`.

- [`cli/activation-follows-desired-state`](<cli-activation-follows-desired-state.requirement.spec-report.md>)

## Evidence

Runs the built CLI to exercise root FQN disable and enable of an authored skill, inspect settings after apply, and prove preview writes nothing.

Platform checks using decision-table, example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

## Verification

- [Acceptance platform checks in root-activation-accepts-unversioned-fqns.test.ts](<../../packages/core/workspace-features/src/lifecycle/activation/root-activation-accepts-unversioned-fqns.test.ts>)
- [Additional process checks in root-activation.e2e.test.ts](<../../apps/cli-e2e/src/root-activation.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/root-activation-accepts-unversioned-fqns.requirement.spec.md#root-activation-names-an-unversioned-extension-identity>)
