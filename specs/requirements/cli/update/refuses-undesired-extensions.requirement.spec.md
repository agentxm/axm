---
type: requirement-spec
id: cli_update_refuses-undesired-extensions
verification:
  - name: "Platform checks in refuses-undesired-extensions.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/update/refuses-undesired-extensions.test.ts
---

# Update is blocked for an extension the workspace does not desire

## Statement

When an update names an extension the workspace does not desire, the update shall be blocked as an unmet precondition before any change and shall leave configuration, lock state, and acquired content untouched.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/refuses-undesired-extensions`.

- [`cli/update/advances-resolution-within-intent`](advances-resolution-within-intent.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
