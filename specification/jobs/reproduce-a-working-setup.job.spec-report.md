---
generated_by: dotspec
type: job-spec-report
source: "../../specs/jobs/align.job.spec.md#reproduce-a-working-setup"
---
[AXM](<../axm.system.spec-report.md>) › [Jobs](<../axm.system.spec-report.md#jobs>)

# Reproduce a working setup

## Job

Get the team’s chosen capabilities ready on a new machine. I can hand over the work when the intended versions and agent settings are in place and local material remains intact.

## Performer

[Maintainer](<../axm.system.spec-report.md#maintainer>)

## Situation

A colleague opens a fresh checkout after the supplier published an update. Our project still relies on the version we assessed.

## Supports

[Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Steps

### Establish a reference

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/align.job.spec.md#establish-a-reference"} -->

Identify which project, versions and local choices apply to this work. Resolve conflicting expectations with the previous maintainer.

### Compare with the agreed setup

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/align.job.spec.md#compare-with-the-agreed-setup"} -->

Check the effective content and settings in the new environment against what the team selected.

**Applies here**

- [Less setup drift](<#less-setup-drift>)

### Confirm the handoff

<!-- dotspec-doc {"type":"job-step-spec-report","documents":"../../specs/jobs/align.job.spec.md#confirm-the-handoff"} -->

Restore missing material, resolve unexpected differences and check that my colleague can continue the task independently.

**Applies here**

- [Faster handoffs](<#faster-handoffs>)

## Outcomes

### Less setup drift

<!-- dotspec-doc {"type":"desired-outcome-spec-report","documents":"../../specs/jobs/align.job.spec.md#less-setup-drift"} -->

Reduce discrepancies between the agreed setup and the state used by a collaborator.

**Supported by**

- [A sync check reports whether managed output needs updating](<../requirements/cli-sync-check-reports-convergence.requirement.spec-report.md>)
- [Reconcile a workspace](<../features/reconcile-a-workspace.feature.spec-report.md>)
- [Sync never changes configuration and never advances a satisfying resolution](<../requirements/cli-sync-preserves-configuration-and-resolutions.requirement.spec-report.md>)
- [Sync realizes desired additions and removes what desired state no longer includes](<../requirements/cli-sync-realizes-desired-state.requirement.spec-report.md>)

#### Applies to

[Compare with the agreed setup](<#compare-with-the-agreed-setup>)

### Faster handoffs

<!-- dotspec-doc {"type":"desired-outcome-spec-report","documents":"../../specs/jobs/align.job.spec.md#faster-handoffs"} -->

Reduce the time a new contributor spends resolving setup differences before continuing a shared task.

#### Applies to

[Confirm the handoff](<#confirm-the-handoff>)

## Open questions

Which differences are deliberate local choices?

## Evidence

The situation and outcomes are hypotheses. Follow a maintainer and a contributor through a handoff. Ask which differences the contributor expected and which blocked the first task.

## Related specifications

**Supported by**

- [Workspace selections](<../concept-uses/workspace-selections.concept-use.spec-report.md>)

---

[View source](<../../specs/jobs/align.job.spec.md#reproduce-a-working-setup>)
