---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/tooling/terminal-lab-blind-transfers.requirement.spec.md#reviewers-can-judge-two-real-transfers-before-learning-their-order"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Reviewers can judge two real transfers before learning their order

## Statement

The lab shall run one steady and one paused transfer of the same archive in random order in fresh projects, revealing the order only after both commands succeed, the server confirms both schedules and the reviewer answers.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

Maintainers need repeatable evidence for the exact change under consideration.

### Origin

Established as `tooling/terminal-lab-blind-transfers`.

- [`tooling/terminal-lab-live-scenarios`](<tooling-terminal-lab-live-scenarios.requirement.spec-report.md>)

## Evidence

Process checks using example (per-change).

A PTY captures everything the reviewer can see before answering, including live CLI output, and the server supplies evidence independent of the CLI. One trial cannot establish the distribution of orders or whether a reviewer can distinguish them.

## Verification

- [Process checks in terminal-lab-comparison.e2e.test.ts](<../../apps/cli-e2e/src/terminal-lab-comparison.e2e.test.ts>)

---

[View source](<../../specs/requirements/tooling/terminal-lab-blind-transfers.requirement.spec.md#reviewers-can-judge-two-real-transfers-before-learning-their-order>)
