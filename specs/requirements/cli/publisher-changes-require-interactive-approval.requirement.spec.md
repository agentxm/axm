---
type: requirement-spec
id: cli_publisher-changes-require-interactive-approval
verification:
  - name: "Platform checks in publisher-changes-require-interactive-approval.test.ts"
    source: ../../../packages/core/workspace-features/src/lifecycle/publisher-changes-require-interactive-approval.test.ts
---

# Accepting a Registry extension from a different publisher needs a person's approval

## Statement

When an apply would replace an accepted Registry binding with one published under a different publisher for the same extension, every route that can make that acceptance shall report the change in preview without changing anything, shall stop as approval required naming interactive approval when no prompt can open, and shall record the new binding only after a person approves it at a prompt; an acceptance under the same publisher, or a first acceptance, shall not be treated as such a change.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `cli/publisher-changes-require-interactive-approval`.

- [`cli/update/preview-is-pure`](update/preview-is-pure.requirement.spec.md)

- [`cli/install/preview-is-pure`](install/preview-is-pure.requirement.spec.md)

- `cli/skills/update/preview-is-pure`

## Evidence

Platform checks using example, decision-table (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
