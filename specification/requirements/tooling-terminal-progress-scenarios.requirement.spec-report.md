---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/tooling/terminal-progress-scenarios.requirement.spec.md#the-terminal-lab-reproduces-fast-slow-interrupted-and-overlapping-work"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The terminal lab reproduces fast, slow, interrupted and overlapping work

## Statement

The terminal lab shall provide replayable operation timelines for fast success, delayed startup, work without a known total, measured progress, a stall followed by recovery, a successful retry, workspace contention and concurrent work with partial failure.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

Maintainers need repeatable evidence for the exact change under consideration.

### Origin

Established as `tooling/terminal-progress-scenarios`.

- [`cli/activity-reports-observed-work`](<cli-activity-reports-observed-work.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

The screen folds synthetic lifecycle events at selected times. These examples establish the work available to the renderer, independent of terminal timing and network behavior.

## Verification

- [Memory checks in timed-operations.test.ts](<../../apps/cli/src/test-support/gallery/samples/timed-operations.test.ts>)

---

[View source](<../../specs/requirements/tooling/terminal-progress-scenarios.requirement.spec.md#the-terminal-lab-reproduces-fast-slow-interrupted-and-overlapping-work>)
