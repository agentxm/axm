---
type: requirement-spec
id: cli_install_apply-realizes-the-previewed-closure
verification:
  - name: "Platform checks in apply-realizes-the-previewed-closure.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/install/apply-realizes-the-previewed-closure.test.ts
---

# An unchanged install request applies the plan shown in its preview

## Statement

When an install preview is followed by an apply of the same request against an unchanged workspace, the install shall realize exactly the closure the preview described, committing the same plan candidate and the same units, and the described extension shall be present in the workspace afterwards; if material workspace state changes after preparation, apply shall reject the stale candidate without overwriting the intervening change, including warm no-op installs.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Fewer unexpected changes](../../../jobs/acquire.job.spec.md#fewer-unexpected-changes)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Extension adoption](../../../axm.system.spec.md#extension-adoption)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/apply-realizes-the-previewed-closure`.

- [`cli/install/preview-is-pure`](preview-is-pure.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Open questions

The install preview lists the closure's units and plan candidate but no artifact paths or target surfaces, while the apply lists both; whether a preview should describe target surfaces, as skill and subagent creation do, is unresolved, so this specification requires agreement on the plan candidate and unit set only.
