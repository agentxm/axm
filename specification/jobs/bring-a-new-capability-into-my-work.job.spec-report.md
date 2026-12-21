---
generated_by: dotspec
type: job-spec-report
source: "../../specs/jobs/acquire.job.spec.md#bring-a-new-capability-into-my-work"
---
[AXM](<../axm.system.spec-report.md>) › [Jobs](<../axm.system.spec-report.md#jobs>)

# Bring a new capability into my work

## Job

Choose and adopt a suitable capability. I am ready when I know where it came from, what it changes and whether my tools can use it.

## Performer

[Practitioner](<../axm.system.spec-report.md#practitioner>)

## Situation

I need a type of review I have never performed. Someone else has a method that might work with the agents I use.

## Supports

[Extension adoption](<../goals.md#extension-adoption>)

## Steps

### Identify a capability gap

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/acquire.job.spec.md#identify-a-capability-gap"} -->

Decide what I need the agent to accomplish and what I can safely provide. Compare the demands of candidate methods with my constraints.

**Applies here**

- [Faster assessment](<#faster-assessment>)

### Assess the change

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/acquire.job.spec.md#assess-the-change"} -->

Identify what would be added or replaced, which agents are affected and what I would need to undo.

**Applies here**

- [Fewer unexpected changes](<#fewer-unexpected-changes>)

### Confirm the fit

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/acquire.job.spec.md#confirm-the-fit"} -->

Try the selected method on a representative task. Keep it, replace it or undo the changes based on what I observe.

## Outcomes

### Fewer unexpected changes

<!-- dotspec-doc {"type":"desired-outcome-spec-report","documents":"../../specs/jobs/acquire.job.spec.md#fewer-unexpected-changes"} -->

Reduce the number of changes I discover only after I accept a capability.

**Supported by**

- [An unchanged install request applies the plan shown in its preview](<../requirements/cli-install-apply-realizes-the-previewed-closure.requirement.spec-report.md>)
- [Install preview describes the plan without changing any state](<../requirements/cli-install-preview-is-pure.requirement.spec-report.md>)
- [Install records the accepted resolution in the lockfile](<../requirements/cli-install-records-accepted-resolution.requirement.spec-report.md>)
- [Review and install extensions](<../features/review-and-install-extensions.feature.spec-report.md>)

#### Applies to

[Assess the change](<#assess-the-change>)

### Faster assessment

<!-- dotspec-doc {"type":"desired-outcome-spec-report","documents":"../../specs/jobs/acquire.job.spec.md#faster-assessment"} -->

Reduce the time from identifying a gap to finding a method I can justify trying.

#### Applies to

[Identify a capability gap](<#identify-a-capability-gap>)

## Open questions

What evidence do I need to trust the author for this kind of work?

## Evidence

The situation and outcomes are hypotheses. Ask a practitioner to walk through their last adoption decision. Compare the changes they anticipated with what they had to investigate or undo.

## Related specifications

**Supported by**

- [Adopt a skill after reviewing its effects](<../use-cases/adopt-a-skill-after-reviewing-its-effects.use-case.spec-report.md>)

---

[View source](<../../specs/jobs/acquire.job.spec.md#bring-a-new-capability-into-my-work>)
