---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/machine-findings-carry-only-facts.requirement.spec.md#machine-lint-output-carries-facts-and-no-advice"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Machine lint output carries facts and no advice

## Statement

When lint runs in machine output mode, each reported finding shall carry only fact fields, and the run shall emit no advisory or suggestion content on any channel.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/machine-findings-carry-only-facts`.

- [`cli/lint/findings-name-the-violated-invariant`](<cli-lint-findings-name-the-violated-invariant.requirement.spec-report.md>)

## Evidence

Platform checks using contract (per-change).

Machine output mode and its channels are adapter concepts, so the lint adapter over a captured Output is the lowest layer that exercises both clauses; no process is needed to observe what it emitted.

## Verification

- [Platform checks in machine-findings-carry-only-facts.test.ts](<../../apps/cli/src/root/lint/machine-findings-carry-only-facts.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/machine-findings-carry-only-facts.requirement.spec.md#machine-lint-output-carries-facts-and-no-advice>)
