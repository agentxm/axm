---
type: feature-spec
---

# Review and install extensions

## Description

Compare planned and actual changes to an existing workspace.

## Purpose

Let a person assess the effect of adopting a capability before committing to it.

## Supports

- [Fewer unexpected changes](../jobs/acquire.job.spec.md#fewer-unexpected-changes)
- [Less unapproved change](../jobs/govern.job.spec.md#less-unapproved-change)

## Groups

- [Adopt a skill](../use-cases/install.use-case.spec.md)
- [Install preview describes the plan without changing any state](../requirements/cli/install/preview-is-pure.requirement.spec.md)
- [An unchanged install request applies the plan shown in its preview](../requirements/cli/install/apply-realizes-the-previewed-closure.requirement.spec.md)
- [Install records the accepted resolution in the lockfile](../requirements/cli/install/records-accepted-resolution.requirement.spec.md)
- [Install leaves unrelated configuration and unowned content untouched](../requirements/cli/install/preserves-unrelated-and-unowned-state.requirement.spec.md)
