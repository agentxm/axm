---
type: requirement-spec
id: cli_root-activation-accepts-unversioned-fqns
verification:
  - name: "Acceptance platform checks in root-activation-accepts-unversioned-fqns.test.ts"
    source: ../../../packages/core/workspace-features/src/lifecycle/activation/root-activation-accepts-unversioned-fqns.test.ts
  - name: "Additional process checks in root-activation.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/root-activation.e2e.test.ts
---

# Root activation names an unversioned extension identity

## Statement

Root enable and disable shall accept an unversioned FQN for every installable extension type, route it through the same activation use case as the typed form, and reject other target grammar as usage before workspace work. A fully qualified target shall never change an extension with a different owner. Preview shall leave durable state unchanged.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/root-activation-accepts-unversioned-fqns`.

- [`cli/activation-follows-desired-state`](activation-follows-desired-state.requirement.spec.md)

## Evidence

Runs the built CLI to exercise root FQN disable and enable of an authored skill, inspect settings after apply, and prove preview writes nothing.

Platform checks using decision-table, example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
