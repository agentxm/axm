---
generated_by: dotspec
type: use-case-spec-report
source: "../../specs/use-cases/install.use-case.spec.md#adopt-a-skill-after-reviewing-its-effects"
---
[AXM](<../axm.system.spec-report.md>) › [Use cases](<../axm.system.spec-report.md#use-cases>)

# Adopt a skill after reviewing its effects

## Goal

Make a selected skill available to configured agents without changing unrelated material.

## Primary actor

[Practitioner](<../axm.system.spec-report.md#practitioner>)

## Main success scenario

<!-- dotspec-doc {"type":"scenario-spec-report","documents":"../../specs/use-cases/install.use-case.spec.md#main-success-scenario"} -->

1. I request a preview of an install. AXM shows the planned changes and leaves my workspace alone.
   - **Illustrates:** [Install preview](<../requirements/cli-install-preview-is-pure.requirement.spec-report.md>)
2. I accept the same change against the unchanged workspace. AXM applies the plan, records the accepted source and reports the resulting units.
   - **Illustrates:** [Apply the prepared plan](<../requirements/cli-install-apply-realizes-the-previewed-closure.requirement.spec-report.md>) and [record the selection](<../requirements/cli-install-records-accepted-resolution.requirement.spec-report.md>).

## Extensions

### A destination changes

<!-- dotspec-doc {"type":"use-case-extension-spec-report","documents":"../../specs/use-cases/install.use-case.spec.md#a-destination-changes"} -->

#### Condition

At step 2 the material workspace state changes after preparation.

#### Handling

1. AXM rejects the stale plan and preserves the intervening edit. I can review the new state before trying again.

## Success guarantees

The agreed units are present with the accepted resolution recorded.

## Minimal guarantees

A refused operation leaves unrelated and unowned content intact.

## System boundary

**Subject system:** [AXM](<../axm.system.spec-report.md>)

## Goal level

User task.

## Supports

[Bring a new capability into my work](<../jobs/bring-a-new-capability-into-my-work.job.spec-report.md>)

## Sequence

This order is representative. A practitioner can request several previews or proceed directly to installation. Applying changes requires [authority over the affected resources](<../rules/workspace-changes-require-authority.rule.spec-report.md>) in either case.

## Related specifications

**Feature**

- [Review and install extensions](<../features/review-and-install-extensions.feature.spec-report.md>)

---

[View source](<../../specs/use-cases/install.use-case.spec.md#adopt-a-skill-after-reviewing-its-effects>)
