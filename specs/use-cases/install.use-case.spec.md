---
type: use-case-spec
---

# Adopt a skill after reviewing its effects

## Goal

Make a selected skill available to configured agents without changing unrelated material.

## Primary actor

[Practitioner](../axm.system.spec.md#practitioner)

## System boundary

**Subject system:** [AXM](../axm.system.spec.md)

## Goal level

User task.

## Supports

[Bring a new capability into my work](../jobs/acquire.job.spec.md)

## Main success scenario

1. I request a preview of an install. AXM shows the planned changes and leaves my workspace alone.
   - **Illustrates:** [Install preview](../requirements/cli/install/preview-is-pure.requirement.spec.md)
2. I accept the same change against the unchanged workspace. AXM applies the plan, records the accepted source and reports the resulting units.
   - **Illustrates:** [Apply the prepared plan](../requirements/cli/install/apply-realizes-the-previewed-closure.requirement.spec.md) and [record the selection](../requirements/cli/install/records-accepted-resolution.requirement.spec.md).

## Extensions

### A destination changes

#### Condition

At step 2 the material workspace state changes after preparation.

#### Handling

1. AXM rejects the stale plan and preserves the intervening edit. I can review the new state before trying again.

## Success guarantees

The agreed units are present with the accepted resolution recorded.

## Minimal guarantees

A refused operation leaves unrelated and unowned content intact.

## Sequence

This order is representative. A practitioner can request several previews or proceed directly to installation. Applying changes requires [authority over the affected resources](../rules/workspace-authority.rule.spec.md) in either case.
