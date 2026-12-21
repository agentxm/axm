---
type: requirement-spec
id: cli_unsettled-units-state-their-reason
verification:
  - name: "Memory checks in unsettled-units-state-their-reason.test.ts"
    source: ../../../apps/cli/src/unsettled-units-state-their-reason.test.ts
---

# A unit that did not settle as planned says why, and what it was left in

## Statement

At every supported width, including unbounded streams, and at quiet, normal and verbose detail, human output shall name each unsettled unit beside its full reason or an explicit statement that no reason was supplied, omit the machine category code, describe shared reasons and dispositions once where applicable, distinguish retained, restored, unverified and incomplete work, identify sync sources, versions and downgrade risk separately from extension names, and identify unattempted work by name with its reason except where another reason already explains the stop at quiet or normal detail, when AXM may group that work while naming small interrupted groups.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)
- [Extension adoption](../../axm.system.spec.md#extension-adoption)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/unsettled-units-state-their-reason`.

- [`cli/mutations-are-closure-atomic`](mutations-are-closure-atomic.requirement.spec.md)

## Evidence

Memory checks using example, property (per-change).

The reason is the sentence a producer settled its unit with, carried on the resolution. Which units fail, and why, belongs to those producers and is not decided here.

Examples and the property drive the settled operation document. That a producer settles a failed unit with a reason at all is witnessed by the producers' own tests, not decided here. To close this gap, bind producer evidence here if a producer is ever allowed to settle a unit unsettled without a stated reason.
