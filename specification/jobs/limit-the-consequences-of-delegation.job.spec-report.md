---
generated_by: dotspec
type: job-spec-report
source: "../../specs/jobs/govern.job.spec.md#limit-the-consequences-of-delegation"
---
[AXM](<../axm.system.spec-report.md>) › [Jobs](<../axm.system.spec-report.md#jobs>)

# Limit the consequences of delegation

## Job

Keep changes within the authority I grant. I am ready to proceed once I can distinguish approved effects from those requiring a new decision.

## Performer

[Maintainer](<../axm.system.spec-report.md#maintainer>)

## Situation

A useful extension could introduce executable behavior or replace shared settings. I need to understand what I would authorize.

## Supports

[Safe repetition](<../goals.md#safe-repetition>)

## Steps

### Set limits

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/govern.job.spec.md#set-limits"} -->

Decide which material I will share, what actions may run and what changes I can accept on another person’s behalf.

### Identify affected resources

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/govern.job.spec.md#identify-affected-resources"} -->

Determine whose material can change and whether someone else must decide first.

**Applies here**

- [Less unapproved change](<#less-unapproved-change>)

### Reassess a decision

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/govern.job.spec.md#reassess-a-decision"} -->

Check what changed since approval. Stop or narrow the delegation if the new effects exceed the scope I accepted.

**Applies here**

- [Timely intervention](<#timely-intervention>)

## Outcomes

### Less unapproved change

<!-- dotspec-doc {"type":"desired-outcome-spec-report","documents":"../../specs/jobs/govern.job.spec.md#less-unapproved-change"} -->

Reduce changes to resources beyond the approved scope.

**Supported by**

- [Install leaves unrelated configuration and unowned content untouched](<../requirements/cli-install-preserves-unrelated-and-unowned-state.requirement.spec-report.md>)
- [Reconcile a workspace](<../features/reconcile-a-workspace.feature.spec-report.md>)
- [Review and install extensions](<../features/review-and-install-extensions.feature.spec-report.md>)
- [Sync preserves content outside declaration or ownership authority](<../requirements/cli-sync-preserves-unowned-agent-content.requirement.spec-report.md>)

#### Applies to

[Identify affected resources](<#identify-affected-resources>)

### Timely intervention

<!-- dotspec-doc {"type":"desired-outcome-spec-report","documents":"../../specs/jobs/govern.job.spec.md#timely-intervention"} -->

Reduce the time between a material change in risk and my opportunity to intervene.

#### Applies to

[Reassess a decision](<#reassess-a-decision>)

## Open questions

When should approval be revisited after the environment changes?

## Evidence

The situation and outcomes are hypotheses. Ask a maintainer about the last update they declined. Establish what they believed had changed and whether they could prevent it from taking effect.

---

[View source](<../../specs/jobs/govern.job.spec.md#limit-the-consequences-of-delegation>)
