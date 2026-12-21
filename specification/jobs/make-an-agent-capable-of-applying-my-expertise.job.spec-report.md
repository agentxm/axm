---
generated_by: dotspec
type: job-spec-report
source: "../../specs/jobs/enable.job.spec.md#make-an-agent-capable-of-applying-my-expertise"
---
[AXM](<../axm.system.spec-report.md>) › [Jobs](<../axm.system.spec-report.md#jobs>)

# Make an agent capable of applying my expertise

## Job

Give the agent the instructions, materials and criteria needed for a task I know well. I am ready to delegate when a representative attempt meets my standard without another explanation.

## Performer

[Author](<../axm.system.spec-report.md#author>)

## Situation

I keep correcting the same mistake in reviews. I know the checks that catch it, but the agent lacks my context.

## Supports

[Authoring and creation](<../goals.md#authoring-and-creation>)

## Steps

### Define success

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/enable.job.spec.md#define-success"} -->

Choose an example of the task and the mistakes that make a result unusable. Identify what a person familiar with the work would know to look for.

### Teach the method

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/enable.job.spec.md#teach-the-method"} -->

Give the agent the method, tools and boundaries it needs. Cover exceptions that call for a human decision.

### Check readiness

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/enable.job.spec.md#check-readiness"} -->

Observe a trial on work I understand. Identify which instructions or tools were missing and revise the preparation.

**Applies here**

- [Less repeated explanation](<#less-repeated-explanation>)
- [Reliable delegation](<#reliable-delegation>)

## Outcomes

### Less repeated explanation

<!-- dotspec-doc {"type":"desired-outcome-spec-report","documents":"../../specs/jobs/enable.job.spec.md#less-repeated-explanation"} -->

Reduce the amount of context I must repeat on a new task of the same kind.

**Supported by**

- [A new skill is scaffolded for the shared Skill policy location and every configured agent](<../requirements/cli-skills-new-scaffolds-for-every-configured-agent.requirement.spec-report.md>)
- [Prepare a skill](<../features/prepare-a-skill.feature.spec-report.md>)
- [Skill creation preview describes the scaffold without creating any state](<../requirements/cli-skills-new-preview-is-pure.requirement.spec-report.md>)
- [Version changes the selected authored manifest while preserving other content](<../requirements/cli-version-changes-only-the-authored-manifest-version.requirement.spec-report.md>)

#### Applies to

[Check readiness](<#check-readiness>)

### Reliable delegation

<!-- dotspec-doc {"type":"desired-outcome-spec-report","documents":"../../specs/jobs/enable.job.spec.md#reliable-delegation"} -->

Reduce the share of delegated attempts that require me to redo a decision I already explained.

#### Applies to

[Check readiness](<#check-readiness>)

## Open questions

Which representative trials are enough to justify delegation?

## Evidence

The situation and outcomes are hypotheses. Compare the author’s last attempt before and after introducing a reusable method. Ask which corrections remained and whether the author would delegate the next example.

---

[View source](<../../specs/jobs/enable.job.spec.md#make-an-agent-capable-of-applying-my-expertise>)
