---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/tooling/terminal-lab-observations.requirement.spec.md#terminal-inspections-distinguish-fixture-evidence-visible-silence-and-protected-changes"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Terminal inspections distinguish fixture evidence, visible silence and protected changes

## Statement

The lab shall distinguish a requested retry or transfer schedule from matching observed traffic, account for silence from launch through the first and last visible changes to exit, and report protected workspace differences by path and change kind without file contents.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

Maintainers need repeatable evidence for the exact change under consideration.

### Origin

Established as `tooling/terminal-lab-observations`.

## Evidence

Memory checks using example (per-change).

Recorded requests, elapsed times and snapshots isolate the evidence rules from scheduling and terminal rendering. Process runs establish how the observations are gathered.

## Verification

- [Memory checks in observations.test.ts](<../../apps/cli/src/test-support/lab/observations.test.ts>)

---

[View source](<../../specs/requirements/tooling/terminal-lab-observations.requirement.spec.md#terminal-inspections-distinguish-fixture-evidence-visible-silence-and-protected-changes>)
