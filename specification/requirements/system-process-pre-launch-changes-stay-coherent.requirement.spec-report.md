---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/system/process/pre-launch-changes-stay-coherent.requirement.spec.md#pre-launch-contract-changes-land-as-one-coherent-break-without-compatibility-paths"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Pre-launch contract changes land as one coherent break without compatibility paths

## Statement

Until public launch, a contract change shall land as one coherent break that updates every affected producer, consumer, test, fixture, and document together, and shall not add compatibility shims, aliases, dual paths, or deprecation windows.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

Human and agent reviewers enforce the clean-break policy on each change; the evidence establishes only that the policy is declared.

## Supports

- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/pre-launch-changes-stay-coherent`.

## Evidence

Repository checks using contract (per-change).

The obligation is review-enforced; the repository supplies its declaration in the committed agent instructions from which every change is directed.

The obligation is time-boxed to the pre-launch period and its evidence establishes only that the clean-break policy is declared in the committed agent instructions; it cannot observe whether an individual change honored the policy. To close this gap, public launch of AXM, when backward compatibility returns to scope and this obligation is retired or superseded by the launch compatibility policy in the same change.

## Verification

- [Repository checks in pre-launch-changes-stay-coherent.test.ts](<../../scripts/pre-launch-changes-stay-coherent.test.ts>)

---

[View source](<../../specs/requirements/system/process/pre-launch-changes-stay-coherent.requirement.spec.md#pre-launch-contract-changes-land-as-one-coherent-break-without-compatibility-paths>)
