---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/apply-realizes-the-previewed-closure.requirement.spec.md#an-unchanged-install-request-applies-the-plan-shown-in-its-preview"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An unchanged install request applies the plan shown in its preview

## Statement

When an install preview is followed by an apply of the same request against an unchanged workspace, the install shall realize exactly the closure the preview described, committing the same plan candidate and the same units, and the described extension shall be present in the workspace afterwards; if material workspace state changes after preparation, apply shall reject the stale candidate without overwriting the intervening change, including warm no-op installs.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Fewer unexpected changes](<../jobs/bring-a-new-capability-into-my-work.job.spec-report.md#fewer-unexpected-changes>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/apply-realizes-the-previewed-closure`.

- [`cli/install/preview-is-pure`](<cli-install-preview-is-pure.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Open questions

The install preview lists the closure's units and plan candidate but no artifact paths or target surfaces, while the apply lists both; whether a preview should describe target surfaces, as skill and subagent creation do, is unresolved, so this specification requires agreement on the plan candidate and unit set only.

## Verification

- [Platform checks in apply-realizes-the-previewed-closure.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/apply-realizes-the-previewed-closure.test.ts>)

## Related specifications

**Feature**

- [Review and install extensions](<../features/review-and-install-extensions.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/install/apply-realizes-the-previewed-closure.requirement.spec.md#an-unchanged-install-request-applies-the-plan-shown-in-its-preview>)
